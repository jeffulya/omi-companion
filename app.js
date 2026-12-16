import * as dropbox from "./dropbox.js";
import * as demo from "./demo.js";
import { prepare, find, words, snippet, pieces } from "./search.js";

const $ = id => document.getElementById(id);
const state = { source: null, items: [], query: "", filter: "all", mode: "both" };
let shown = null, listScroll = 0;

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(k => k != null));
  return n;
}
const marked = (text, ws) => pieces(text, ws).map(([t, hit]) => hit ? el("mark", {}, t) : t);
const clock = s => { s = Math.floor(s); const m = Math.floor(s / 60) % 60, h = Math.floor(s / 3600), ss = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`; };
const time = d => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const length = s => s < 60 ? "under a minute" : Math.round(s / 60) + " min";
function day(d) {
  const start = x => new Date(x).setHours(0, 0, 0, 0), ago = Math.round((start(new Date()) - start(d)) / 864e5);
  return ago === 0 ? "Today" : ago === 1 ? "Yesterday"
    : d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}
const capital = s => s[0].toUpperCase() + s.slice(1);

async function refresh() {
  const files = await state.source.load();
  const recaps = new Map(files.filter(f => f.kind === "recap").map(f => [f.value.id, f.value]));
  state.items = files.filter(f => f.kind === "data").map(({ value: c }) => {
    const recap = recaps.get(c.id), first = c.segments.find(s => s.text !== "[unclear]");
    return prepare({ ...c, recap, when: new Date(c.started), title: recap?.title || first?.english || "No speech" });
  }).sort((a, b) => b.when - a.when);
  drawList();
  drawDetail();
}

function drawList() {
  const ws = words(state.query), found = find(state.items, state.query, state.filter), open = current();
  for (const b of $("filters").children) b.setAttribute("aria-pressed", b.dataset.filter === state.filter);
  const out = [];
  let last = null;
  for (const c of found) {
    const d = day(c.when);
    if (d !== last) out.push(el("h2", {}, last = d));
    const kinds = [...new Set(c.clips.flatMap(k => k.reasons))].map(capital);
    const line = ws.length ? snippet(c, ws) : c.recap?.summary;
    const a = el("a", { className: "item", href: "#/c/" + encodeURIComponent(c.id) },
      el("b", {}, ...marked(c.title, ws)),
      el("span", { className: "meta" }, [time(c.when), length(c.duration), ...kinds].join(" · ")),
      line && line !== c.title ? el("span", { className: "snippet" }, ...marked(line, ws)) : null);
    if (c.id === open) a.setAttribute("aria-current", "true");
    out.push(a);
  }
  if (!out.length) out.push(el("p", { className: "empty" }, state.items.length
    ? "No conversations match. Try fewer words or a different filter."
    : "No conversations yet. They appear here after your iMac processes them."));
  $("list").replaceChildren(...out);
}

const current = () => location.hash.startsWith("#/c/") ? decodeURIComponent(location.hash.slice(4)) : null;

function drawDetail() {
  const id = current();
  if (id && !shown) listScroll = scrollY;
  const c = state.items.find(x => x.id === id), ws = words(state.query), moved = id !== shown;
  shown = id;
  document.body.classList.toggle("reading", !!id);
  const back = el("button", { id: "back", onclick: () => { location.hash = ""; } }, "Back to list");
  if (!c) {
    $("detail").replaceChildren(...(id ? [back] : []), el("p", { className: "empty" }, id ? "This conversation isn't on this device. Try Sync." : "Choose a conversation to read it."));
    if (!id && moved) scrollTo(0, listScroll);
    return;
  }
  // Three boxes, so that searching or switching language never interrupts a playing clip.
  const [top, clips, text] = moved || !$("detail").querySelector("h2") ? [el("div"), el("div"), el("div")] : [...$("detail").children].slice(1);
  const heading = [el("h2", {}, ...marked(c.title, ws)),
    el("p", { className: "meta" }, [day(c.when), time(c.when), length(c.duration)].join(" · "))];
  if (c.recap) heading.push(el("div", { className: "recap" },
    c.recap.people?.length ? el("b", {}, ...marked("With " + c.recap.people.join(", "), ws)) : null,
    el("p", {}, ...marked(c.recap.summary || "", ws)),
    c.recap.followups?.length ? el("ul", {}, ...c.recap.followups.map(f => el("li", {}, ...marked(f, ws)))) : null));
  top.replaceChildren(...heading);
  if (!clips.childElementCount) clips.append(...c.clips.map(clip));
  const tools = el("div", { className: "tools choices" },
    ...[["both", "Both"], ["original", "Original"], ["english", "English"]].map(([m, label]) => {
      const b = el("button", { onclick: () => { state.mode = m; drawDetail(); } }, label);
      b.setAttribute("aria-pressed", state.mode === m);
      return b;
    }),
    el("button", { onclick: e => copy(c, e.currentTarget) }, "Copy for Claude"));
  const lines = c.segments.map(s => {
    const both = state.mode === "both" && s.english !== s.text;
    return el("div", { className: "line" }, el("time", {}, clock(s.start)), el("div", {},
      state.mode !== "english" ? el("p", { lang: s.language }, ...marked(s.text, ws)) : null,
      state.mode === "english" || both ? el("p", { lang: "en", className: both ? "second" : "" }, ...marked(s.english, ws)) : null));
  });
  text.replaceChildren(tools, ...lines);
  if (!top.isConnected) $("detail").replaceChildren(back, top, clips, text);
  if (moved) {
    const hit = ws.length && $("detail").querySelector(".line mark");
    if (hit) hit.scrollIntoView({ block: "center" });
    else { $("detail").scrollTop = 0; scrollTo(0, 0); }
  }
}

function clip(k) {
  const label = `${capital(k.reasons.join(" and "))}, ${clock(k.start)} to ${clock(k.end)}`;
  const box = el("div", { className: "clip" });
  const play = el("button", { onclick: async () => {
    play.disabled = true;
    play.textContent = "Loading…";
    try {
      const audio = el("audio", { controls: true, src: await state.source.clipUrl(k.file) });
      audio.setAttribute("aria-label", label);
      box.replaceChildren(el("span", { className: "meta" }, label), audio);
      audio.play().catch(() => {});       // some browsers want a second tap
    } catch {
      play.disabled = false;
      play.textContent = "Couldn't load this clip. Try again";
    }
  } }, "Play " + label);
  box.append(play);
  return box;
}

async function copy(c, button) {
  const text = [`Conversation from my Omi archive: ${c.title}`, c.when.toLocaleString(), "",
    ...c.segments.map(s => `[${clock(s.start)}] ${s.text}` + (s.english !== s.text ? `\n    English: ${s.english}` : ""))].join("\n");
  try { await navigator.clipboard.writeText(text); button.textContent = "Copied"; }
  catch { button.textContent = "Couldn't copy"; }
  setTimeout(() => { button.textContent = "Copy for Claude"; }, 2000);
}

let syncing = false;
async function sync() {
  if (syncing) return;
  syncing = true;
  $("sync").disabled = true;
  $("status").textContent = "Checking for new conversations…";
  try {
    const { changed, bad } = await state.source.sync(n => { $("status").textContent = `Downloaded ${n}…`; });
    if (changed) await refresh();
    $("status").textContent = state.source === demo ? "Sample conversations"
      : bad ? `Up to date, but ${bad} file${bad > 1 ? "s" : ""} couldn't be read` : "Up to date";
  } catch (e) {
    if (e instanceof dropbox.SignedOut) return leave(e.message);
    $("status").textContent = navigator.onLine ? "Couldn't sync. " + e.message : "Offline. Showing saved conversations.";
  } finally {
    syncing = false;
    $("sync").disabled = false;
  }
}

async function enter(source) {
  state.source = source;
  $("leave").textContent = source === demo ? "Exit" : "Disconnect";
  $("welcome").hidden = true;
  $("app").hidden = false;
  await refresh();
  await sync();
}
async function leave(message = "") {
  await state.source.signOut();
  Object.assign(state, { source: null, items: [], query: "", filter: "all" });
  $("search").value = "";
  $("list").replaceChildren();
  $("detail").replaceChildren();
  history.replaceState(null, "", location.pathname);
  document.body.classList.remove("reading");
  welcome(message);
}
function welcome(message = "") {
  $("app").hidden = true;
  $("welcome").hidden = false;
  $("connect").hidden = !dropbox.ready();
  $("setup-note").hidden = dropbox.ready();
  $("welcome-error").hidden = !message;
  $("welcome-error").textContent = message;
}

$("connect").onclick = () => dropbox.signIn();
$("demo").onclick = () => enter(demo);
$("sync").onclick = sync;
$("leave").onclick = () => { if (state.source === demo || confirm("Disconnect Dropbox and remove saved conversations from this device? Your archive in Dropbox stays as it is.")) leave(); };
$("search").oninput = e => { state.query = e.target.value; drawList(); drawDetail(); };
$("filters").onclick = e => { if (e.target.dataset.filter) { state.filter = e.target.dataset.filter; drawList(); } };
addEventListener("hashchange", () => { if (state.source) { drawDetail(); drawList(); } });
document.addEventListener("visibilitychange", () => { if (!document.hidden && state.source === dropbox) sync(); });

try {
  await dropbox.finishSignIn();
  if (dropbox.connected()) await enter(dropbox); else welcome();
} catch (e) { welcome(e.message); }
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
