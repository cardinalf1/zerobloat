/* ---------- bring your own question bank ----------
   The SAT module can come with lessons only. Questions are added from a .blackbook file, a Blackbook question_bank.json,
   or a "zerobloat-bank" JSON file (MODULE_FORMAT.md). They live inside the module, marked bank: 1, and addModule keeps
   them when a newer copy of the lessons arrives. */
/* a question that came from a bank: private to whoever added it. full = lent by an admin, so it never goes into this person's own files */
const bankQ = q => !!(q.bank || q.full || /^cb-/.test(q.id));
const bbHasQ = m => m.chapters.some(c => c.questions.length && bbSec(c));
const BK_LV = {E: 'easy', M: 'medium', H: 'hard'};
/* carry a bank (and anything else a lessons-only copy lacks) over to the new version of the module */
function keepBank(old, m){
  if (!bbOn(m)) return; const bare = !bbHasQ(m), at = new Map(old.chapters.map(c => [c.id, c]));
  m.chapters.forEach(c => { const o = at.get(c.id); if (!o) return; const have = new Set(c.questions.map(q => q.id)); c.questions.push(...o.questions.filter(q => (bare || bankQ(q)) && !have.has(q.id))); });
  ['_bank', '_full'].forEach(k => { if (old[k]) m[k] = old[k]; });
  if (old.uid_aliases) m.uid_aliases = {...old.uid_aliases, ...m.uid_aliases};
}
/* one piece of Blackbook HTML → the app's own rich HTML. It is cleaned again (cleanHtml) every time it's shown */
function bkHtml(h, pfx, one){
  if (!h) return '';
  const b = new DOMParser().parseFromString('<body>' + h + '</body>', 'text/html').body, all = s => [...b.querySelectorAll(s)];
  all('.sr-only,script,style').forEach(e => e.remove());
  all('span.bb-math').forEach(e => { const t = (e.dataset.latex || e.textContent).trim(); e.replaceWith('\\(' + (/[^\\]\\$/.test(t) ? t.slice(0, -1) : t) + '\\)'); });
  all('math').forEach(e => e.replaceWith(e.textContent.trim()));
  all('span[role=region]').forEach(e => { if (e.querySelector('u')) return e.replaceWith(...e.childNodes); const u = document.createElement('u'); u.append(...e.childNodes); e.replaceWith(u); });
  all('svg').forEach((s, k) => {
    const id = {}; s.querySelectorAll('[id]').forEach((x, i) => { id[x.id] = `${pfx}${k}_${i}`; x.id = id[x.id]; });
    [s, ...s.querySelectorAll('*')].forEach(x => [...x.attributes].forEach(a => { if (a.value.includes('#')) x.setAttribute(a.name, a.value.replace(/#([\w:.-]+)/g, (t, i) => id[i] ? '#' + id[i] : t)); if (a.name === 'class' || a.name.startsWith('data-')) x.removeAttribute(a.name); }));
    const vb = s.getAttribute('viewBox'), lab = (s.getAttribute('aria-label') || 'Figure').replace(/\s*Refer to long description\.?/, ''); s.removeAttribute('height'); s.removeAttribute('style');
    s.setAttribute('class', 'fig'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', lab); if (vb) s.setAttribute('width', Math.round(Math.min(520, +vb.trim().split(/[\s,]+/)[2] * 1.25))); });
  all('img').forEach(e => { const mi = e.classList.contains('math-img'), i = document.createElement('img'); let w = 0, t = 0;
    const m = /^data:image\/png;base64,(.{44})/.exec(e.getAttribute('src') || ''); if (m) { const v = atob(m[1]), n = o => ((v.charCodeAt(o) << 24) | (v.charCodeAt(o + 1) << 16) | (v.charCodeAt(o + 2) << 8) | v.charCodeAt(o + 3)) >>> 0; w = n(16); t = n(20); }
    i.setAttribute('src', e.getAttribute('src') || ''); i.alt = e.getAttribute('alt') || ''; i.className = mi ? 'mi' : 'fg'; if (mi && t) i.setAttribute('height', t); else if (!mi && w) i.setAttribute('width', w); e.replaceWith(i); });
  all('span').forEach(e => { if (e.closest('svg')) return; if (e.classList.contains('italic')) { const i = document.createElement('em'); i.append(...e.childNodes); e.replaceWith(i); } else e.replaceWith(...e.childNodes); });
  all('*').forEach(e => { if (e.closest('svg') || e.localName === 'img') return; const mid = /text-align:\s*center/.test(e.getAttribute('style') || '');
    [...e.attributes].forEach(a => { if (!['colspan', 'rowspan', 'start', 'type'].includes(a.name)) e.removeAttribute(a.name); }); if (mid) e.setAttribute('style', 'text-align:center'); });
  all('p,div').forEach(e => { if (!e.textContent.trim() && !e.querySelector('svg,img,table')) e.remove(); });
  let t = b.innerHTML.replace(/<!--[\s\S]*?-->/g, '').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  if (one) { const x = /^<p[^>]*>((?:(?!<\/?p\b).)*)<\/p>$/.exec(t); if (x) t = x[1]; }
  return t;
}
function bkQuestion(q, i){
  const p = 'k' + i.toString(36), rw = q.section === 'rw', E = q.difficulty in BK_LV ? q.difficulty : 'M', mcq = q.answer.kind === 'mcq';
  let st = bkHtml(q.stimulusHtml, p + 'a'); const sm = bkHtml(q.stemHtml, p + 'b');
  if (/underlined/.test(sm) && !(st + sm).includes('<u>')) st = bkHtml(String(q.stimulusHtml || '').replace(/<span>([\s\S]*?)<\/span>/g, '<u>$1</u>'), p + 'a');
  const base = !rw ? {E: 40, M: 70, H: 100} : ['BOU', 'FSS', 'TRA', 'WIC'].includes(q.skillCode) ? {E: 25, M: 35, H: 50} : {E: 35, M: 55, H: 80};
  return {id: 'cb-' + q.displayId, uid: q.id, kind: mcq ? 'mcq' : 'numerical', marks: 1, fmt: 'html', level: BK_LV[E], band: q.scoreBand, ...(rw ? {passage: st, stem: sm} : {stem: st + sm}),
    ...(mcq ? {options: q.answer.choices.map((c, k) => bkHtml(c, p + 'o' + k, true)), answer: 'ABCD'.indexOf(q.answer.correct)} : {accepted: q.answer.accepted.map(String)}),
    solution: bkHtml(q.rationaleHtml, p + 's'), source: 'Question bank ' + q.displayId, ...(q.active ? {active: true} : {}), expected_latency_ms: base[E] * 1000};
}
/* adds a bank to the SAT module. Returns how many questions were new, and how many had no skill here */
async function addBank(m, list){
  const skill = {}, have = {}; m.chapters.forEach(c => { if (c.skill) skill[c.skill] = c; skill[c.id] = skill[c.id] || c; c.questions.forEach(q => { have[q.id] = 1; }); });
  let added = 0, lost = 0; const same = {}, al = m.uid_aliases = m.uid_aliases || {}, fresh = {};
  for (let i = 0; i < list.length; i++) {
    if (i % 200 === 199) await new Promise(r => setTimeout(r));   // let the page breathe
    const q = list[i], c = skill[q.skillCode || q.skill]; let o;
    if (q.skillCode !== undefined) {   // Blackbook's own shape
      if (!c || !q.answer || !q.displayId || (q.answer.kind === 'mcq' && ('ABCD'.indexOf(q.answer.correct) < 0 || (q.answer.choices || []).length !== 4)) || (q.answer.kind !== 'mcq' && !(q.answer.accepted || []).length)) { lost++; continue; }
      const key = ((q.stimulusHtml || '') + q.stemHtml + JSON.stringify(q.answer)).replace(/<[^>]+>/g, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
      if (same[key]) { al[q.id] = same[key]; continue; } same[key] = 'cb-' + q.displayId;
      if (have['cb-' + q.displayId]) continue; o = bkQuestion(q, i);
    } else {
      const mc = Array.isArray(q.options), ok = c && q.stem && (mc ? Number.isInteger(q.answer) && q.options[q.answer] !== undefined : (q.accepted || []).length || typeof q.answer === 'number');
      if (!ok) { lost++; continue; }
      o = {marks: 1, ...q, id: String(q.id || 'my-' + hash(JSON.stringify([q.passage, q.stem, q.options]))), kind: mc ? 'mcq' : 'numerical'}; delete o.skill; if (o.accepted) o.accepted = o.accepted.map(String); o.uid = o.uid || o.id;
      if (have[o.id]) continue;
    }
    o.bank = 1; o.level = o.level || 'medium'; o.concept_tags = o.concept_tags || [`${c.title} · ${o.level}`]; have[o.id] = 1; (fresh[c.id] = fresh[c.id] || []).push(o); added++;
  }
  // same answer shuffle as any module, on the new questions only (html ones are left alone)
  const part = {id: m.id, chapters: Object.entries(fresh).map(([id, questions]) => ({id, questions}))}; mixModule(part);
  part.chapters.forEach(x => m.chapters.find(c => c.id === x.id).questions.push(...x.questions));
  if (added) { await saveModules(); modulesChanged(); }
  return {added, lost};
}
const bkSay = r => (r.added ? `${r.added.toLocaleString()} questions added. Drills and tests are open.` : 'No new questions in there.') + (r.lost ? ` ${r.lost} didn't fit a skill or had no answer, so they were left out.` : '');
/* a bank as JSON. True when it was one */
async function importBank(data){
  const L = data && data.questions; if (!Array.isArray(L) || data.chapters || !(data.kind === 'zerobloat-bank' || (L[0] && L[0].skillCode))) return false;
  const m = modules.find(bbOn); if (!m) { toast('These questions belong to the SAT, which isn\'t in your library. Ask whoever runs the site for it.', 5000); return true; }
  const t = toast('Reading your question bank…', 60000); try { toast(bkSay((data.uid_aliases && (m.uid_aliases = {...data.uid_aliases, ...m.uid_aliases}), await addBank(m, L))), 6000); } finally { t.remove(); } return true;
}
/* the Blackbook tab when there are no questions yet */
function viewBBBare(m, sub){
  crumbs([['Library', '#/'], [modTitle(m), '#/m/' + m.id], ['Blackbook']]);
  app().innerHTML = modHeader(m) + moduleTabs(m, 'practice') + bbNav(m, sub) + `<section class="card bbbare"><div class="kick">Bring your own questions</div><h2>${sub === 'test' ? 'Tests need a question bank' : 'Drills and tests need a question bank'}</h2>
    <p>The lessons, their quick checks and the mug cards all work without one. A bank adds drills, timed tests, and ten questions after every lesson.</p>
    <div class="row"><button class="btn pri" data-act="import">＋ Add a question bank</button><a class="btn" href="#/m/${esc(m.id)}">Go to the lessons</a></div>
    <p class="small muted">It takes a <code>.blackbook</code> file with questions in it, or a <code>.json</code> bank you made. ${Cloud.uid() ? 'It\'s saved to your account and only you can open it.' : 'It stays on this device.'} The JSON layout is in <a href="https://github.com/cardinalf1/zerobloat/blob/main/MODULE_FORMAT.md#question-banks" target="_blank" rel="noopener">MODULE_FORMAT.md</a>.</p></section>`;
  app().onclick = null; app().onchange = null;
}
