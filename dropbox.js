// Read-only Dropbox access. Sign-in happens on dropbox.com; this app never sees a password.
import { DROPBOX_APP_KEY as KEY } from "./config.js";
import * as store from "./store.js";

const SAVED = "omi.dropbox", PENDING = "omi.signin";
const here = () => location.origin + location.pathname;
const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const random = () => b64(crypto.getRandomValues(new Uint8Array(48)));
let access = null;

export const ready = () => !!KEY;
export const connected = () => !!localStorage.getItem(SAVED);
export class SignedOut extends Error {}

export async function signIn() {
  const verifier = random(), state = random();
  localStorage.setItem(PENDING, JSON.stringify({ verifier, state }));
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  location.href = "https://www.dropbox.com/oauth2/authorize?" + new URLSearchParams({
    client_id: KEY, response_type: "code", redirect_uri: here(), state, token_access_type: "offline",
    code_challenge: b64(new Uint8Array(hash)), code_challenge_method: "S256",
    scope: "files.metadata.read files.content.read" });
}

// Call on load: completes a sign-in if Dropbox has just sent the user back.
export async function finishSignIn() {
  const p = new URLSearchParams(location.search);
  if (!p.has("state")) return;
  const pending = JSON.parse(localStorage.getItem(PENDING) || "null");
  localStorage.removeItem(PENDING);
  history.replaceState(null, "", here());
  if (!pending || p.get("state") !== pending.state) throw new Error("That sign-in didn't match this device. Please try again.");
  if (p.has("error")) throw new Error("Dropbox wasn't connected.");
  const t = await token({ grant_type: "authorization_code", code: p.get("code"), code_verifier: pending.verifier, redirect_uri: here() });
  localStorage.setItem(SAVED, t.refresh_token);
}

async function token(fields) {
  const r = await fetch("https://api.dropboxapi.com/oauth2/token", { method: "POST", body: new URLSearchParams({ client_id: KEY, ...fields }) });
  if (r.status === 400 || r.status === 401) throw new SignedOut("Dropbox needs you to connect again.");
  if (!r.ok) throw new Error("Dropbox isn't responding. Try again in a minute.");
  const t = await r.json();
  access = { value: t.access_token, until: Date.now() + (t.expires_in - 120) * 1000 };
  return t;
}

async function call(url, headers, body, tries = 5) {
  if (!access || Date.now() > access.until) await token({ grant_type: "refresh_token", refresh_token: localStorage.getItem(SAVED) });
  const r = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + access.value, ...headers }, body });
  if (tries && (r.status === 429 || r.status >= 500)) {
    await new Promise(ok => setTimeout(ok, 1000 * (Number(r.headers.get("Retry-After")) || 2)));
    return call(url, headers, body, tries - 1);
  }
  if (tries && r.status === 401) { access = null; return call(url, headers, body, 0); }
  if (!r.ok) throw Object.assign(new Error("Dropbox error " + r.status), { status: r.status });
  return r;
}
const rpc = async (path, args) =>
  (await call("https://api.dropboxapi.com/2/" + path, { "Content-Type": "application/json" }, JSON.stringify(args))).json();
const download = async path => (await call("https://content.dropboxapi.com/2/files/download",
  { "Dropbox-API-Arg": JSON.stringify({ path }).replace(/[^\x20-\x7e]/g, ch => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0")) })).json();

const kind = path => path.endsWith(".json") && (path.startsWith("/data/") ? "data" : path.startsWith("/recaps/") ? "recap" : null);

// Fetches only what changed since last time.
export async function sync(progress) {
  let cursor = await store.getMeta("cursor"), page, n = 0, bad = 0;
  do {
    try {
      page = cursor ? await rpc("files/list_folder/continue", { cursor })
                    : await rpc("files/list_folder", { path: "", recursive: true, limit: 500 });
    } catch (e) {
      if (!cursor || e.status !== 409) throw e;
      await store.clear(); cursor = null; page = { has_more: true }; continue;   // Dropbox asked us to start over
    }
    const todo = page.entries.filter(f => f[".tag"] === "deleted" || kind(f.path_lower));
    const work = async () => {
      for (let f; (f = todo.shift());) {
        if (f[".tag"] === "deleted") {
          for (const { path } of await store.files())
            if (path === f.path_lower || path.startsWith(f.path_lower + "/")) await store.dropFile(path);
        } else if (f[".tag"] === "file") {
          try {
            await store.putFile(f.path_lower, { path: f.path_lower, kind: kind(f.path_lower), value: await download(f.id) });
            progress(++n);
          } catch (e) { if (e instanceof SyntaxError) bad++; else throw e; }   // one damaged file shouldn't stop the rest
        }
      }
    };
    await Promise.all([work(), work(), work(), work()]);
    await store.setMeta("cursor", cursor = page.cursor);
  } while (page.has_more);
  return { changed: n, bad };
}

export const load = store.files;
export const clipUrl = async file => (await rpc("files/get_temporary_link", { path: "/" + file })).link;

export async function signOut() {
  try { await call("https://api.dropboxapi.com/2/auth/token/revoke", {}); } catch { /* offline: still forget it here */ }
  access = null;
  localStorage.removeItem(SAVED);
  await store.clear();
}
