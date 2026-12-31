// Is this file really the syllabus or paper it says it is? One list of rules for zeroBloat, its module maker and the AI Studio app. No network, no AI, no imports.
// checkFile(want, file, others) looks at the words in the file. It can't prove that a file is real. It says what it saw, so a person can decide.
//   want:   {board, subject, cls, year?}   what the person is studying. Every field can be empty
//   file:   {text, name, url, kind?}       text = the words of all pages, or of the first ten or so. kind: syllabus, sample, paper, scheme or notes
//   others: files like it from the same search, to compare with
// Gives back {v, label, use, why: [sentences], kind, year, cls, marks}. use: fine to take without asking. v is one of VERDICTS.
export const VERDICTS = { board: "From the board's own website", match: "Matches another copy", one: "Looks right, one source", doubt: "Doubtful", wrong: "Not what you're studying" };
const BOARDS = {
  isc: [/\bISC\b|indian school certificate(?! examinations)/i, "ISC", ["cisce.org"]], icse: [/\bICSE\b|indian certificate of secondary education/i, "ICSE", ["cisce.org"]], cbse: [/\bCBSE\b|central board of secondary education/i, "CBSE", ["cbse.gov.in", "cbseacademic.nic.in", "nic.in"]],
  cambridge: [/cambridge (international|igcse|assessment|o level|as )|\bIGCSE\b|\bUCLES\b/i, "Cambridge", ["cambridgeinternational.org"]], sat: [/\bSAT\b|college board/, "SAT", ["collegeboard.org"]], ap: [/\bAP\b[®\s]|advanced placement/, "AP", ["collegeboard.org"]],
  ib: [/international baccalaureate|\bIB\b/, "IB", ["ibo.org"]], edexcel: [/edexcel/i, "Edexcel", ["pearson.com"]], aqa: [/\bAQA\b/, "AQA", ["aqa.org.uk"]], ocr: [/oxford cambridge and rsa|\bOCR\b/, "OCR", ["ocr.org.uk"]],
  jee: [/\bJEE\b|joint entrance examination/i, "JEE", ["nta.ac.in", "nta.nic.in", "jeeadv.ac.in"]], neet: [/\bNEET\b|national eligibility cum entrance/i, "NEET", ["nta.ac.in", "nta.nic.in"]], cuet: [/\bCUET\b/i, "CUET", ["nta.ac.in", "nta.nic.in"]] };
const RIVALS = [["isc", "icse", "cbse", "cambridge", "ib", "edexcel", "aqa", "ocr"]];   // a paper of one of these is not a paper of another
const SAME = { maths: "math", math: "math", mathematics: "math", accounts: "account", accounting: "account", accountancy: "account", computers: "comput", computer: "comput", eco: "econom", geo: "geograph", bio: "biolog", chem: "chemis" };
const CLS = { 9: "IX", 10: "X", 11: "XI", 12: "XII", NINE: "IX", TEN: "X", ELEVEN: "XI", TWELVE: "XII" };
const flat = (s) => " " + String(s || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
export const subjectWords = (s) => flat(s).split(" ").filter((w) => w.length > 2 && !/^(and|the|for|of|class|exam|board|isc|icse|cbse|igcse|main|advanced|paper)$/.test(w)).map((w) => SAME[w] || w);
export const className = (c) => { const x = String(c || "").toUpperCase().replace(/CLASS|GRADE|STD\.?|TH\b|\s/g, ""); return CLS[x] || x; };
export const boardOf = (b) => { const t = flat(b); return Object.keys(BOARDS).find((k) => t.includes(" " + k + " ")) || (/ a level | o level | caie | cie /.test(t) ? "cambridge" : / advanced placement /.test(t) ? "ap" : ""); };
export const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };
const site = (h) => { const p = h.split("."); return p.slice(/^(co|com|org|net|ac|edu|gov|nic|res)$/.test(p[p.length - 2] || "") && p[p.length - 1].length === 2 ? -3 : -2).join("."); };   // files.example.co.in and www.example.co.in are one website
const yearsIn = (t) => [...String(t || "").replace(/\/(19|20)\d\d\/\d\d\//g, "/").matchAll(/(?<![\d.])((?:19|20)\d\d)(?:\s*[-–/]\s*((?:20)?\d\d)(?!\d))?/g)].map((m) => (m[2] && +m[2].slice(-2) === (+m[1] + 1) % 100 ? +m[1] + 1 : +m[1])).filter((y) => y > 1989 && y < 2100);

/** What the words say: the kind of file, its exam year, class, marks and questions. */
export function factsOf(file) {
  const text = String(file.text || ""), head = text.slice(0, 5000), tag = decode(`${file.name || ""} ${String(file.url || "").replace(/^https?:\/\/[^/]+/, "")}`).replace(/[_+-]+/g, " ").replace(/(\d{4}) (\d\d)\b/g, "$1-$2"), n = flat(text);
  const c = /\b(?:class|grade|std)\s*[-–:.]?\s*(xii|xi|ix|x|12|11|10|9)(?:th)?\b/i.exec(head) || /\b(?:class|grade|std)\s*(xii|xi|ix|x|12|11|10|9)(?:th)?\b/i.exec(tag), m = /(?:maximum|max\.?|total|full)\s*marks?\s*[:\-–=]?\s*\(?\s*(\d{2,3})\b|\bmarks?\s*[:\-–]\s*(\d{2,3})\b/i.exec(head);
  const asked = new Set([...text.matchAll(/(?:^|\n)\s*(?:Q(?:uestion|ues|\.)?\s*\.?\s*)?(\d{1,2})\s*[.):]?\s+(?=\S)/gi)].map((x) => +x[1]).filter((x) => x > 0 && x < 91)).size, given = (text.match(/[[(]\s*\d{1,2}\s*(?:marks?)?\s*[\])]/gi) || []).length, hours = /\b(?:time|duration)\b[^\n]{0,40}?(?:\d|one|two|three)[^\n]{0,14}?(?:hours?|hrs?|minutes?|mins?)/i.test(head) || /\b(?:three|two|\d)\s+hours\b/i.test(head);
  const headYears = yearsIn(head), tagYears = yearsIn(tag), kind = file.kind && file.kind !== "notes" ? file.kind : /marking scheme|answer key|mark scheme/i.test(head.slice(0, 1500) + tag) ? "scheme" : /specimen|sample (question )?paper|\bSQP\b/i.test(head.slice(0, 1500) + tag) ? "sample" : /syllab|curricul|scope of (the )?syllabus|course (and exam )?description/i.test(head.slice(0, 2500) + tag) && asked < 40 && !hours ? "syllabus" : (m || hours) && (asked > 4 || given > 4) ? "paper" : file.kind || "notes";
  // the year that the first page and the file's name agree on, else the newest on the first page
  const year = headYears.find((y) => tagYears.includes(y)) || (headYears.length ? Math.max(...headYears) : tagYears.length ? Math.max(...tagYears) : null);
  return { kind, year, headYears, tagYears, cls: c ? className(c[1]) : "", marks: m ? +(m[1] || m[2]) : null, hours, asked, given, words: n.trim() ? n.trim().split(" ").length : 0 };
}
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

/** How much of the shorter file is also in the other one, from 0 to 1. */
export function alike(a, b) {
  const set = (t) => { const w = flat(t).trim().split(" ").slice(0, 12000), s = new Set(); for (let i = 0; i + 5 <= w.length; i++) s.add(w.slice(i, i + 5).join(" ")); return s; };
  const x = set(a), y = set(b), [s, l] = x.size < y.size ? [x, y] : [y, x]; if (s.size < 60) return 0; let n = 0; for (const k of s) if (l.has(k)) n++; return n / s.size;
}

export function checkFile(want, file, others = [], today = new Date()) {
  const f = factsOf(file), why = [], text = String(file.text || ""), host = hostOf(file.url), all = `${file.name || ""} ${decode(file.url || "")} ${text}`, mine = boardOf(`${want.board || ""} ${want.subject || ""}`), top = `${file.name || ""} ${text.slice(0, 6000)}`, paper = f.kind !== "syllabus" && f.kind !== "notes";
  const out = (v, use) => ({ v, label: VERDICTS[v], use, why, kind: f.kind, year: f.year, cls: f.cls, marks: f.marks });
  const official = !!mine && BOARDS[mine][2].some((h) => host === h || host.endsWith("." + h));
  if (f.words < 60) { why.push(text.trim() ? "There's almost no text in it." : "It's a scan or a picture, so its words couldn't be read here."); if (!official) return out("doubt", false); why.push("It comes from the board's own website, so open it and look."); return out("board", true); }
  let doubt = 0; const no = (s) => { doubt++; why.push(s); };
  // the board
  const seen = Object.keys(BOARDS).filter((k) => BOARDS[k][0].test(top));
  if (mine && seen.includes(mine)) why.push(`It says ${BOARDS[mine][1]}.`);
  else if (mine) { const rival = RIVALS.find((r) => r.includes(mine))?.find((k) => k !== mine && seen.includes(k)); if (rival) { why.push(`It says ${BOARDS[rival][1]}, not ${BOARDS[mine][1]}.`); return out("wrong", false); } no(`It doesn't say ${BOARDS[mine][1]} anywhere near the start.`); }
  else if (want.board && !flat(top).includes(flat(want.board).trimEnd())) no(`It doesn't name ${want.board} near the start.`);
  // the subject. In the first pages, since a book list may name every subject
  const W = subjectWords(want.subject), low = flat(`${file.name || ""} ${text.slice(0, 9000)}`), miss = W.filter((w) => !low.includes(" " + w));
  if (W.length && miss.length === W.length) { if (!mine || !seen.includes(mine) || !/^(sat|jee|neet|cuet|ap)$/.test(mine)) { why.push(`It doesn't mention ${want.subject}.`); return out("wrong", false); } } else if (miss.length) no(`Only part of “${want.subject}” is in it.`); else if (W.length) why.push(`It's about ${want.subject}.`);
  // the class
  const c = className(want.cls); if (f.cls && /^(IX|X|XI|XII)$/.test(c) && f.cls !== c) { if (f.kind === "syllabus" && new RegExp(`\\b(class|grade)\\s*[-–:]?\\s*${c}\\b`, "i").test(text)) why.push(`It covers Class ${c} too.`); else { why.push(`It's for Class ${f.cls}.`); return out("wrong", false); } } else if (f.cls) why.push(`Class ${f.cls}.`);
  // the year
  if (!f.year) no("No exam year on it."); else if (f.tagYears.length && f.headYears.length && !f.tagYears.some((y) => f.headYears.includes(y) || f.headYears.includes(y - 1) || f.headYears.includes(y + 1))) no(`Its name says ${Math.max(...f.tagYears)} but the first page says ${Math.max(...f.headYears)}.`); else why.push(`Year ${f.year}.`);
  if ((f.kind === "paper" || f.kind === "scheme") && f.year > today.getFullYear()) no(`The ${f.year} exam hasn't happened yet, so this can't be a real past paper.`);
  if (f.year && want.year && f.kind === "syllabus" && +want.year !== f.year) why.push(`You asked for ${want.year}.`);
  // the format
  if (f.kind === "sample" || f.kind === "paper") { if (f.asked < 4 && f.given < 4) no("It has hardly any numbered questions."); if (!f.marks && !f.hours) no("It has no total marks or time on the first page."); else why.push([f.marks && `${f.marks} marks`, f.asked > 3 && `${f.asked} numbered questions`].filter(Boolean).join(", ") + (f.marks || f.asked > 3 ? "." : "It gives the time allowed.")); }
  if (f.kind === "syllabus" && (f.words < 250 || (all.match(/\b(unit|section|chapter|topics?|theory|practical|marks|aims|objectives|paper)\b/gi) || []).length < 6)) no("It doesn't look like a full syllabus.");
  if (f.kind === "notes") why.push("It looks like notes or a book, not an official paper.");
  // words that give away something made up, guessed or stolen
  const odd = /guess(ed)? paper|predicted|prediction|expected (questions?|paper)|most (likely|expected)|important questions|memory[- ]based|model (test |question )?paper|\bmock\b|pre[- ]?board|unit test|practice set|test series|question bank|half[- ]yearly/i.exec(top); if (odd && !(official || (mine === "sat" && /practice/i.test(odd[0])))) no(`It says “${odd[0].toLowerCase()}”, so the board didn't set it.`);
  if (/\bleaked\b|not (to be|for) (released|circulat)|confidential until/i.test(top)) no("It may be a leaked paper.");
  // another copy, from another website
  const twins = []; let clash = null;
  for (const o of others) { if (!o || o === file || !o.text || (o.url && o.url === file.url)) continue; const h = hostOf(o.url); if (h && host && site(h) === site(host)) continue; const s = alike(text, o.text), g = factsOf(o); if (s >= 0.9 && (!g.year || !f.year || g.year === f.year)) twins.push(h || "another file"); else if (s >= 0.4 && s < 0.9 && g.year === f.year && g.kind === f.kind && f.year) clash = h || "another file"; }
  if (twins.length) why.push(`The same text is on ${[...new Set(twins)].slice(0, 3).join(", ")}.`); else if (clash) no(`The copy on ${clash} for the same year has different text.`);
  if (official) { why.push("It comes from the board's own website."); return out("board", true); }
  if (doubt) return out("doubt", false); if (f.kind === "notes") return out("doubt", false);
  return twins.length ? out("match", true) : out("one", true);
}
