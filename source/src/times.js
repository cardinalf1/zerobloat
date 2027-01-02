/* ---------- how long a module takes ----------
   The AI (or person) that writes a lesson puts `minutes` on it. A lesson without a believable number gets an estimate from what is in it.
   A module's time is its lessons added up, like the "read" bar: cards and questions are on top, because nobody does them only once.
   Nothing here is saved in the module, so an estimate never turns into the author's own number. */
const MIN_MAX = 180;
const MIN_TEXT = new Set('title md text caption body head rows stem options feedback solution reveal explanation before after lines steps items parts prompt q a def statement mission why instructions'.split(' '));
const MIN_EXTRA = {predict: .5, mcq: .5, check: .5, cloze: 1, faded: 1.5, sort: 1, chain: 1, anatomy: 1, basis: .5, table: .3, image: .3, svg: .3, plot: 1.5, desmos: 1.5, desmos3d: 1.5, interactive: 2, html: 2, scene3d: 1.5, run: 3};   // thinking, answering and playing, on top of reading
/* 12, "12", "12 minutes", "10-15" (the middle) and "1 hour" are all fine. Anything else, or more than three hours, is not an answer: 0 */
function minsOf(v){
  const t = /^\s*(?:about|around|~)?\s*(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(m|mins?|minutes?|h|hrs?|hours?)?\.?\s*$/i.exec(v == null ? '' : String(v)); if (!t) return 0;
  const x = (+t[1] + +(t[2] || t[1])) / 2 * (/^h/i.test(t[3] || '') ? 60 : 1); return x >= 1 && x <= MIN_MAX ? Math.round(x) : 0;
}
function wordsIn(v, key){
  if (typeof v === 'string') return MIN_TEXT.has(key) ? v.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length : 0;
  if (Array.isArray(v)) return v.reduce((s, x) => s + wordsIn(x, key), 0);
  return v && typeof v === 'object' ? Object.keys(v).reduce((s, k) => s + wordsIn(v[k], k), 0) : 0;
}
const LT = new WeakMap();
function lessonTime(s){   // {min, own}: own = the author's number
  let t = LT.get(s); if (t) return t;
  const own = minsOf(s.minutes), B = (s.blocks || []).filter(b => b && typeof b === 'object');
  t = own ? {min: own, own: true} : {min: B.length ? Math.max(1, Math.min(MIN_MAX, Math.round(wordsIn(B, '') / 180 + B.reduce((n, b) => n + (MIN_EXTRA[b.type] || 0) + (b.live || b.trace ? 1.5 : 0), 0)))) : 0, own: false};
  LT.set(s, t); return t;
}
/* lessons with their place in the module: [{min, own, read}] */
const lessonTimes = (m, chs) => chs.flatMap(c => c.submodules.map(s => ({...lessonTime(s), read: !!P.read[ck(m, c) + '/' + s.id]})));
const sumMin = L => L.reduce((n, t) => n + t.min, 0);
const moduleMinutes = m => sumMin(m.chapters.flatMap(c => c.submodules.map(lessonTime)));
/* a lesson's minutes are only ever roughly right, so long totals are rounded to 5 */
function fmtMin(n){ if (n < 60) return n + ' min'; n = Math.round(n / 5) * 5; const h = Math.floor(n / 60); return h + ' h' + (n % 60 ? ` ${n % 60} min` : ''); }
const etaBit = (n, title) => n ? `<span class="eta" title="${esc(title)}"><span aria-hidden="true">◷</span> <span class="sr">About </span>${fmtMin(n)}</span>` : '';
/* the time beside a module, a chapter or a lesson. left: also say what is still to go, once some of it is read */
function etaTag(L, left){
  const all = sumMin(L), own = L.filter(t => t.own).length, todo = sumMin(L.filter(t => !t.read));
  return etaBit(all, `${L.length === 1 ? 'Time for this lesson' : 'Time for all the lessons'}. ${own === L.length ? 'Set by whoever wrote it.' : own ? 'Partly set by whoever wrote it, partly estimated by zeroBloat.' : 'Estimated by zeroBloat from what is in it.'} Cards and questions are extra.`)
    + (left && todo && todo < all ? `<span class="eta-left">${fmtMin(todo)} left</span>` : '');
}
