// Invented conversations for trying the app. Nothing here is real.
const at = (days, h, m) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(h, m, 0, 0); return d; };
const make = (id, when, lines, clips = [], recap = null) => {
  const segments = lines.map(([start, language, text, english]) => ({ start, end: start + 6, language, text, english: english || text }));
  return [{ path: "/data/" + id, kind: "data", value: { id, started: when.toISOString(), duration: lines.at(-1)[0] + 20, segments, clips } },
    ...(recap ? [{ path: "/recaps/" + id, kind: "recap", value: { id, ...recap } }] : [])];
};
export const load = async () => [
  ...make("demo-1", at(0, 10, 15), [
    [2, "en", "Hi, this is Karen from Northfield Recruiting. Is now a good time?"],
    [9, "en", "Sure, I have about ten minutes."],
    [14, "en", "The role is hybrid, three days in the office. They want to start in February."],
    [31, "en", "What does the interview process look like?"],
    [36, "en", "Two rounds. I can hold Tuesday at three for the first one, and I'll need your resume by Friday."],
    [48, "en", "Tuesday at three works. I'll send it tonight."],
  ], [], { title: "Recruiter call about a hybrid role", people: ["Karen, Northfield Recruiting"], detail: "full",
    summary: "Karen called about a hybrid role, three days a week in the office, with a February start. There are two interview rounds, and the first is held for Tuesday at 3:00.",
    followups: ["Send resume by Friday", "First interview Tuesday at 3:00"] }),
  ...make("demo-2", at(0, 18, 40), [
    [3, "ru", "Мама, привет! Ты помнишь, как дедушка потерял очки?", "Hi, Mom! Do you remember how Grandpa lost his glasses?"],
    [11, "ru", "Конечно! Он искал их целый час, а они были у него на голове!", "Of course! He looked for them for an hour, and they were on his head!"],
    [20, "ru", "[unclear]", "[unclear]"],
    [34, "ru", "А ещё он обвинил кота!", "And he also blamed the cat!"],
    [52, "ru", "В субботу приедем к вам на обед. Что привезти?", "We'll come over for lunch on Saturday. What should we bring?"],
    [60, "ru", "Ничего не надо. Ну, может быть, хлеб.", "Nothing. Well, maybe some bread."],
  ], [{ start: 0, end: 48, reasons: ["laughter"], file: "demo" }],
  { title: "Catching up with Mom", people: ["Mom"], detail: "brief", summary: "Laughed about Grandpa's glasses and planned lunch for Saturday." }),
  ...make("demo-3", at(1, 19, 5), [
    [4, "ru", "С днём рождения тебя, с днём рождения тебя!", "Happy birthday to you, happy birthday to you!"],
    [22, "en", "Make a wish! Blow out the candles!"],
    [30, "ru", "Ура! Кто хочет торт?", "Hooray! Who wants cake?"],
  ], [{ start: 0, end: 27, reasons: ["singing"], file: "demo" }]),
  ...make("demo-4", at(3, 9, 30), [
    [2, "en", "I looked at the boiler. The valve is worn out, and that's why you're losing pressure."],
    [12, "en", "How much would it cost to replace it?"],
    [16, "en", "A hundred and eighty with labor. I can come back Thursday morning between nine and eleven."],
    [27, "en", "Okay, let's do Thursday."],
  ], [], { title: "Boiler repair visit", people: ["Repair technician"], detail: "full",
    summary: "The boiler is losing pressure because of a worn valve. Replacing it costs $180 including labor.",
    followups: ["Technician returns Thursday between 9:00 and 11:00"] }),
];
export const sync = async () => ({ changed: 0, bad: 0 });
export const signOut = async () => {};
// Three soft notes standing in for a saved clip.
export const clipUrl = async () => {
  const rate = 8000, n = rate * 3, v = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2,
    5000 * Math.sin(2 * Math.PI * [262, 330, 392][Math.floor(i / rate)] * i / rate) * (1 - (i % rate) / rate), true);
  return URL.createObjectURL(new Blob([v], { type: "audio/wav" }));
};
