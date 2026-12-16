// Saved copy on this device, so the app opens instantly and works offline.
const open = new Promise((ok, no) => {
  const r = indexedDB.open("omi-companion", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("files"); r.result.createObjectStore("meta"); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function run(name, mode, fn) {
  const tx = (await open).transaction(name, mode), req = fn(tx.objectStore(name));
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok(req?.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
export const files = () => run("files", "readonly", s => s.getAll());
export const putFile = (path, value) => run("files", "readwrite", s => s.put(value, path));
export const dropFile = path => run("files", "readwrite", s => s.delete(path));
export const getMeta = key => run("meta", "readonly", s => s.get(key));
export const setMeta = (key, value) => run("meta", "readwrite", s => s.put(value, key));
export async function clear() {
  await run("files", "readwrite", s => s.clear());
  await run("meta", "readwrite", s => s.clear());
}
