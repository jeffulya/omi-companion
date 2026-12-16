// Ignores case and treats ё as е. Keeps length, so positions match the original text.
export const fold = s => s.toLowerCase().replace(/ё/g, "е");
export const words = q => fold(q).split(/\s+/).filter(Boolean);

export function prepare(c) {
  const parts = [c.title, c.recap?.summary, ...(c.recap?.people || []), ...(c.recap?.followups || [])];
  for (const s of c.segments) parts.push(s.text, s.english);
  c.hay = fold(parts.filter(Boolean).join("\n"));
  return c;
}

export function find(items, query, filter) {
  const ws = words(query);
  return items.filter(c =>
    (filter === "all" || c.clips.some(k => k.reasons.includes(filter))) && ws.every(w => c.hay.includes(w)));
}

// The line that best explains why a conversation matched.
export function snippet(c, ws) {
  let best = null, most = 0;
  for (const s of c.segments) for (const t of [s.text, s.english]) {
    const f = fold(t || ""), n = ws.filter(w => f.includes(w)).length;
    if (n > most) { most = n; best = t; }
  }
  return best;
}

// Splits text into [piece, isMatch] pairs.
export function pieces(text, ws) {
  const f = fold(text), hit = new Uint8Array(text.length);
  for (const w of ws) for (let i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + 1)) hit.fill(1, i, i + w.length);
  const out = [];
  for (let i = 0, j; i < text.length; i = j) {
    for (j = i; j < text.length && hit[j] === hit[i]; j++);
    out.push([text.slice(i, j), !!hit[i]]);
  }
  return out;
}
