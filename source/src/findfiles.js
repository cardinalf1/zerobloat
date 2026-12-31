/* The official syllabus and sample papers, in the Files step. zeroBloat keeps a list of what's on the boards' own websites (supabase/functions/maker/boards.ts).
   People open a link there, download the file and drop it in: the boards allow a list that links back, not copying. A dropped file is known by its name, so it gets its year and source by itself. */
let ffMore = false;
const FF = {key: '', rows: null, err: '', all: false, busy: false};
const ffText = a => [a.board, a.subject].map(x => x.trim()).filter(Boolean).join(' ').slice(0, 300), ffCls = c => ({9: 'IX', 10: 'X', 11: 'XI', 12: 'XII'})[String(c).replace(/class|grade|th\b|\s/gi, '')] || String(c).replace(/class|grade|\s/gi, '').toUpperCase();
const FFSAME = {maths: 'math', math: 'math', mathematics: 'math', accounts: 'account', accounting: 'account', accountancy: 'account', computers: 'comput', computer: 'comput', geo: 'geograph', eco: 'econom', bio: 'biolog', chem: 'chemis'};
const ffWords = s => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !/^(and|the|for|of|class|exam|board|isc|icse|cbse)$/.test(w)).map(w => FFSAME[w] || w);
/* the files for this subject and class, newest first. Files that don't say their class stay in */
function ffPick(files, a){
  const W = ffWords(a.subject), c = ffCls(a.cls), low = f => ' ' + f.n.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' '), has = (f, w) => low(f).includes(' ' + w), mine = files.filter(f => !f.c || !c || !/^(IX|X|XI|XII)$/.test(c) || f.c === c);
  let out = W.length ? mine.filter(f => W.every(w => has(f, w))) : []; if (!out.length && W.length > 1) out = mine.filter(f => W.some(w => w.length > 4 && has(f, w)));
  return out.sort((x, y) => (y.y || 0) - (x.y || 0) || x.n.localeCompare(y.n));
}
const ffFile = u => { let n = u.split(/[?#]/)[0].split('/').pop(); try { n = decodeURIComponent(n); } catch(e) {} return ffBare(n); }, ffBare = n => n.replace(/\.pdf$/i, '').replace(/\s*\(\d+\)$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();   // browsers add (1) to a second copy and change some characters
const ffHost = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch(e) { return ''; } }, ffFound = name => { const n = ffBare(name); return n && (FF.rows || []).flatMap(s => s.files).find(f => ffFile(f.u) === n); };
const FFK = {syllabus: 'Syllabus', sample: 'Specimen paper', paper: 'Past paper', scheme: 'Marking scheme'};
const ffTitle = f => `${FFK[f.k]}${f.y ? ' ' + f.y : ''}${f.c ? `, Class ${f.c}` : ''}`;
async function ffLoad(a){
  const key = ffText(a); if (!key || !Cloud.uid() || FF.busy || FF.key === key) return; FF.busy = true;
  try { FF.rows = await Cloud.rpc('board_find', {p_text: key}); FF.err = ''; } catch(e) { FF.rows = null; FF.err = e.message; }
  FF.key = key; FF.busy = FF.all = false; const b = $('#ff'); if (b) { b.innerHTML = ffDraw(MK.a); ffWire(b); }
  if (ffText(MK.a) !== key) ffLoad(MK.a);
}
const ffRow = f => { const got = MH.files.some(x => x.url === f.u); return `<li><span class="mh-fn"><b>${esc(ffTitle(f))}</b><span class="small muted">${esc(f.n)}${f.a ? ', with answers' : ''}${+f.ok ? `. ${clS(+f.ok, 'person', 'people')} checked it` : ''}</span></span>${got ? '<span class="small">Added ✓</span>' : `<a class="btn sm" href="${esc(f.u)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(ffTitle(f) + ', ' + f.n)}">Open ↗</a>`}</li>`; };
function ffDraw(a){
  if (!a.subject.trim()) return ''; const q = [a.board, a.subject, a.cls && 'class ' + a.cls].filter(x => x && x.trim()).join(' '), g = t => `https://www.google.com/search?q=${encodeURIComponent(q + ' ' + t)}`;
  const search = `<p class="small">Search for it yourself: <a href="${esc(g('official syllabus pdf'))}" target="_blank" rel="noopener">the syllabus</a>, <a href="${esc(g('official sample papers with marking scheme pdf'))}" target="_blank" rel="noopener">sample papers</a>, <a href="${esc(g('previous year question papers pdf'))}" target="_blank" rel="noopener">past papers</a>. Take files from the board's own website when you can.</p>`;
  if (!Cloud.uid()) return search; if (FF.key !== ffText(a)) return '<p class="small muted">Looking for the official files…</p>'; if (FF.err) return `<p class="small">The list of official files didn't load. ${esc(FF.err)}</p>` + search;
  const S = FF.rows || [], L = ffPick(S.flatMap(s => s.files), a), syl = L.filter(f => f.k === 'syllabus'), pap = L.filter(f => f.k !== 'syllabus'), few = FF.all ? pap : pap.slice(0, 8), hosts = [...new Set(L.map(f => ffHost(f.u)))];
  const more = S.filter(s => s.links.length).map(s => `<p class="small"><b>${esc(s.name)}</b>: ${s.links.map(l => `<a href="${esc(/^https:/.test(l.u) ? l.u : '#')}" target="_blank" rel="noopener noreferrer">${esc(l.t)}</a>`).join(', ')}. ${esc(s.note)}</p>`).join('');
  if (!L.length) return (S.length ? `<p>${S.some(s => s.files.length) ? `The list has nothing for “${esc(a.subject)}”. The board may call it something else.` : 'Get the files from the official page, then drop them all in the box below.'}</p>${more}` : `<p>zeroBloat doesn't know ${a.board.trim() ? `where ${esc(a.board)} keeps its files` : 'your board yet. Type it in the first step to see its official pages'}.</p>`) + search;
  return `<ol class="ff-how"><li>Press Open. The file opens on ${esc(andList(hosts))}.</li><li>Download it there.</li><li>Do that for the syllabus and as many papers as you like, then drop them all in the box below together.</li></ol>
    ${syl.length ? `<h3>Syllabus</h3><p class="small muted">Pick the year of your own exam.</p><ul class="mh-list">${syl.slice(0, 6).map(ffRow).join('')}</ul>` : '<p class="note">No syllabus for this subject on the list. Look on the official page below, or paste it in the last step.</p>'}
    ${pap.length ? `<h3>${clS(pap.length, 'paper')}, newest first</h3><ul class="mh-list">${few.map(ffRow).join('')}</ul>${pap.length > few.length ? `<button type="button" class="btn sm ghost" data-ff="all">Show all ${pap.length}</button>` : ''}` : ''}${more}`;
}
const ffBox = a => a.subject.trim() ? `<section class="ff card"><h2>Syllabus and papers for ${esc([a.board, a.subject, a.cls].filter(x => x.trim()).join(' '))}</h2><div id="wf" aria-live="polite">${wfHtml(a)}</div><details class="mk-peek" ${ffMore ? 'open' : ''} id="ffd"><summary>Get them yourself from the official website</summary><div id="ff">${ffDraw(a)}</div></details></section>` : '';
function ffWire(b = $('#ff')){ if (!b) return; const w = $('#wf'), dd = $('#ffd'); if (w && !w._w) { w._w = 1; wfWire(w); wfLoad(); } if (dd) dd.ontoggle = () => { ffMore = dd.open; }; const x = $('[data-ff=all]', b); if (x) x.onclick = () => { FF.all = true; b.innerHTML = ffDraw(MK.a); ffWire(b); }; }
/* what a dropped file is, when it's one from the list */
function ffKnow(name){ const f = ffFound(name); return f && {name: `${ffTitle(f)}: ${f.n} (${ffHost(f.u)})`.slice(0, 80), kind: f.k, url: f.u, year: f.y}; }
/* the lines for somebody's own AI: it can open these itself */
function ffLines(a){ if (FF.key !== ffText(a) || !FF.rows) return []; const L = ffPick(FF.rows.flatMap(s => s.files), a), S = L.filter(f => f.k === 'syllabus').slice(0, 3), P = L.filter(f => f.k !== 'syllabus').slice(0, 12), O = FF.rows.flatMap(s => s.links);
  return !L.length && !O.length ? [] : ['Official files and pages I know of. Start with these if you can open links, and check that the year is right:', ...[...S, ...P].map(f => `- ${ffTitle(f)}: ${f.n} ${f.u}`), ...O.map(l => `- ${l.t}: ${l.u}`)]; }

/* ---------- anywhere on the web: search, fetch each file, look inside, and say whether it's real (supabase/functions/maker/find.ts and realcheck.js) ---------- */
const WF = {key: '', st: null, busy: '', rows: null, pages: [], err: '', stop: false};
const wfWant = a => ({board: a.board.trim(), subject: a.subject.trim(), cls: a.cls.trim()}), wfKey = a => JSON.stringify(wfWant(a));
let PDFJS = null;
/* the words on the first pages. '' for a scan, null when it can't be opened */
async function pdfText(buf, max = 12){
  if (!document.documentElement.dataset.web) return null;   // the reader only comes with the website
  try {
    if (!PDFJS) { PDFJS = await import(new URL('pdf/pdf.min.mjs', location.href.split('#')[0]).href); PDFJS.GlobalWorkerOptions.workerSrc = new URL('pdf/pdf.worker.min.mjs', location.href.split('#')[0]).href; }
    const job = PDFJS.getDocument({data: new Uint8Array(buf.slice(0)), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0}), d = await job.promise, out = [];
    for (let i = 1; i <= Math.min(max, d.numPages); i++) { const c = await (await d.getPage(i)).getTextContent(); out.push(c.items.map(x => x.str + (x.hasEOL ? '\n' : '')).join('')); }
    job.destroy(); return out.join('\n').slice(0, 400000);
  } catch(e) { PDFJS = PDFJS && PDFJS.getDocument ? PDFJS : null; return null; }
}
const wfDraw = () => { const b = $('#wf'); if (b) { b.innerHTML = wfHtml(MK.a); wfWire(b); } };
async function wfLoad(){ if (!Cloud.uid() || WF.st) return; try { WF.st = await Cloud.rpc('find_state'); } catch(e) { WF.st = {on: false}; } wfDraw(); }
const wfFetch = async f => { const r = await Cloud.send('/functions/v1/maker', {auth: true, body: {do: 'get', url: f.url}, raw: true}); return r; };
async function wfGo(a){
  const key = wfKey(a), want = wfWant(a); Object.assign(WF, {key, busy: 'Searching the web', rows: null, pages: [], err: '', stop: false}); wfDraw();
  try {
    const got = await mhFn({do: 'find', ...want}); WF.pages = got.pages; const rows = got.files.map(f => ({...f, st: 'wait'})); WF.rows = rows; WF.st = null;
    if (WF.key !== key) return; const todo = rows.slice(); let n = 0;
    const work = async () => { for (let f; (f = todo.shift()) && !WF.stop && WF.key === key;) {
      WF.busy = `Opening file ${++n} of ${rows.length}`; wfDraw();
      try { const b = await wfFetch(f), buf = await b.arrayBuffer(); f.data = b64(buf); f.text = await pdfText(buf); f.st = 'got'; } catch(e) { f.st = 'link'; f.why = e.message; } } };
    await Promise.all([work(), work(), work()]); if (WF.key !== key) return;
    wfJudge(want); WF.busy = ''; wfDraw(); wfLoad();
  } catch(e) { WF.err = e.message; WF.busy = ''; WF.st = null; wfDraw(); wfLoad(); }
}
/* every file is compared with the others, so this runs once they're all here */
function wfJudge(want){
  const got = WF.rows.filter(f => f.st === 'got'), asFile = f => ({text: f.text || '', name: f.name, url: f.url}), all = got.map(asFile);
  got.forEach((f, i) => { f.is = RC.checkFile(want, all[i], all.filter((_, j) => j !== i)); f.on = false; });
  const seen = new Set(), rank = {board: 0, match: 1, one: 2, doubt: 3, wrong: 4}, order = {syllabus: 0, sample: 1, paper: 2, scheme: 3, notes: 4};
  got.sort((x, y) => rank[x.is.v] - rank[y.is.v]).forEach(f => { f.same = got.some(g => g !== f && seen.has(g) && (g.data === f.data || (f.is.year === g.is.year && f.is.kind === g.is.kind && RC.alike(f.text || '', g.text || '') > .95))); seen.add(f); f.on = f.is.use && !f.same && f.is.kind !== 'syllabus'; });   // a syllabus is never ticked for somebody
  const L = got.filter(f => f.is.kind === 'syllabus' && f.is.use && !f.same); if (L.length) { const best = L.sort((x, y) => (y.is.year || 0) - (x.is.year || 0) || rank[x.is.v] - rank[y.is.v])[0]; best.best = true; }
  WF.rows.sort((x, y) => (x.is ? 0 : 1) - (y.is ? 0 : 1) || !x.is || order[x.is.kind] - order[y.is.kind] || (y.is.year || 0) - (x.is.year || 0));
}
const wfRow = (f, i) => { const t = f.is, there = MH.files.some(x => x.url === f.url), name = t && t.year ? `${FFK[t.kind] || 'Notes'} ${t.year}` : f.name;
  return `<li><label class="check wf-row"><input type="checkbox" data-wf="${i}" ${f.on || there ? 'checked' : ''} ${there ? 'disabled' : ''}><span><b>${esc(name)}</b>${t ? ` <span class="wf-v ${t.v}">${esc(t.label)}</span>` : ''}${f.best ? ' <span class="small">Newest one that looks right</span>' : ''}<span class="small muted">${esc((t ? t.why : [f.why]).join(' '))}</span></span></label><a class="small" href="${esc(/^https?:/.test(f.url) ? f.url : '#')}" target="_blank" rel="noopener noreferrer">${esc(f.host)} ↗</a></li>`; };
function wfHtml(a){
  if (!Cloud.uid()) return '<p class="small">Sign in and zeroBloat can look for the syllabus and papers for you.</p>'; const s = WF.st, mine = WF.key === wfKey(a);
  if (mine && WF.busy) return `<p class="wf-busy">${esc(WF.busy)}…</p><p class="small muted">It looks inside each file, so this takes a minute or two.</p>${WF.rows ? '<button type="button" class="btn sm ghost" data-w="stop">Stop here</button>' : ''}`;
  const go = !s ? '' : !s.on ? '<p class="small muted">Searching for you is switched off right now.</p>' : `<p><button type="button" class="btn ${mine && WF.rows ? 'sm ghost' : 'pri'}" data-w="go" ${s.left ? '' : 'disabled'}>${mine && WF.rows ? 'Search again' : 'Find the syllabus and papers for me'}</button> <span class="small muted">${s.left ? `${clS(s.left, 'search', 'searches')} left today. Searches with Tavily.` : 'No searches left today.'}</span></p>`;
  if (!mine || (!WF.rows && !WF.err)) return `${s && s.on ? '<p>zeroBloat looks on any public website, opens what it finds and checks whether it\'s real. You choose what to use.</p>' : ''}${go}`;
  if (WF.err) return `<p class="note">${esc(WF.err)}</p>${go}`;
  const R = WF.rows.map((f, i) => [f, i]), ok = R.filter(([f]) => f.is && f.is.v !== 'doubt' && f.is.v !== 'wrong' && !f.same), odd = R.filter(([f]) => f.is && f.is.v === 'doubt' && !f.same), link = R.filter(([f]) => f.st === 'link'), bad = R.filter(([f]) => f.is && (f.is.v === 'wrong' || f.same)).length, n = R.filter(([f]) => f.on && !MH.files.some(x => x.url === f.url)).length, ul = L => `<ul class="mh-list">${L.map(([f, i]) => wfRow(f, i)).join('')}</ul>`;
  const syl = ok.filter(([f]) => f.is.kind === 'syllabus'), pap = ok.filter(([f]) => f.is.kind !== 'syllabus');
  return `${syl.length ? `<h3>Syllabus</h3><p class="small muted">Open it with the link on the right, check the year, then tick the one for your exam. Everything is built on it.</p>${ul(syl)}` : '<p class="note">It found no syllabus that looks right. Add yours below, or paste it in a later step. zeroBloat never makes one up.</p>'}
    ${pap.length ? `<h3>${clS(pap.length, 'paper')} that ${pap.length === 1 ? 'looks' : 'look'} right</h3>${ul(pap)}` : '<p>No papers that look right this time.</p>'}
    ${odd.length ? `<details class="mk-peek"><summary>${clS(odd.length, 'doubtful file')}</summary><p class="small muted">Left out unless you tick them. Questions from them won't get an exam year.</p>${ul(odd)}</details>` : ''}
    ${link.length ? `<details class="mk-peek"><summary>${clS(link.length, 'file')} to open yourself</summary><p class="small muted">These websites didn't let zeroBloat take a copy. Download what you want and drop it in the box below.</p><ul class="mh-list">${link.map(([f]) => `<li><span class="mh-fn"><b>${esc(f.name)}</b><span class="small muted">${esc(f.why)}</span></span><a class="btn sm" href="${esc(/^https?:/.test(f.url) ? f.url : '#')}" target="_blank" rel="noopener noreferrer">${esc(f.host)} ↗</a></li>`).join('')}</ul></details>` : ''}
    ${bad ? `<p class="small muted">${clS(bad, 'more file')} left out: the same again, or for something else.</p>` : ''}
    <p><button type="button" class="btn pri" data-w="add" ${n ? '' : 'disabled'}>Add ${n ? clS(n, 'ticked file') : 'the ticked files'}</button></p><p class="small muted">The check reads the words and compares copies. It can't prove a file is real, so look at anything important yourself.</p>${go}`;
}
function wfWire(b){
  $$('[data-wf]', b).forEach(x => x.onchange = () => { WF.rows[+x.dataset.wf].on = x.checked; const open = $$('details', b).map(d => d.open); wfDraw(); $$('details', b).forEach((d, i) => { d.open = open[i]; }); });
  $$('[data-w]', b).forEach(x => x.onclick = () => { const w = x.dataset.w; if (w === 'go') wfGo(MK.a); else if (w === 'stop') { WF.stop = true; x.disabled = true; } else wfAdd(); });
}
function wfAdd(){
  const bad = []; let n = 0;
  for (const f of WF.rows) { if (!f.on || MH.files.some(x => x.url === f.url)) continue;
    if (MH.files.length >= 30 || MH.files.reduce((s, x) => s + x.data.length, f.data.length) > FMAX) { bad.push(f.name); continue; } if (MH.files.some(x => x.data === f.data)) continue;
    MH.files.push({name: `${FFK[f.is.kind] || 'Notes'}${f.is.year ? ' ' + f.is.year : ''}: ${f.name.replace(/\.pdf$/i, '')} (${f.host})`.slice(0, 80), kind: f.is.kind, mime: 'application/pdf', data: f.data, url: f.url, year: f.is.year, is: f.is, ok: f.is.kind === 'syllabus' ? false : undefined}); n++; }
  mhSort(); mhFilesDraw(); wfDraw(); toast(bad.length ? `${clS(n, 'file')} added. ${clS(bad.length, 'file')} didn't fit: all files together can be about 9 MB.` : `${clS(n, 'file')} added below.`, 5000);
}

/* Admin > AI: the search */
async function adFind(box){
  const s = await Cloud.rpc('admin_find'); if (!box.isConnected) return; const d = document.createElement('section');
  d.innerHTML = `<h2>Finding syllabuses and papers</h2><p class="small muted">Lets people press one button in the Files step. zeroBloat searches the web, opens the PDFs and checks whether they're real. Each time costs 3 of Tavily's searches.</p>
    ${s.tail ? `<form class="acf" id="wfset"><p>Key ending in <b>${esc(s.tail)}</b>. Used ${clS(+s.today, 'time')} today and ${clS(+s.month, 'time')} this month.</p><div class="row tcdates"><label>Times a day for one person<input class="inp" type="number" name="person" min="0" max="100" value="${+s.person}"></label><label>Times a day for everyone<input class="inp" type="number" name="all" min="0" max="10000" value="${+s.all}"></label></div><p class="small muted">Tavily's free plan has 1,000 searches a month, which is about 11 times a day all month long.</p><div class="row"><button class="btn sm">Save</button><button type="button" class="btn sm ghost" data-gone>Remove the key</button></div></form>` : '<p class="note">Off, because it needs a free Tavily key. Sign up at <a href="https://app.tavily.com" target="_blank" rel="noopener">app.tavily.com</a> (no card), copy the key that starts with tvly- and paste it here.</p>'}
    <form class="acf" id="wfkey"><label class="f"><span>${s.tail ? 'Replace the key' : 'Tavily key'}</span><input class="inp" type="password" name="key" autocomplete="off" spellcheck="false" maxlength="200" required></label><div class="row"><button class="btn">Save the key</button></div></form>`;
  box.appendChild(d); const f = $('#wfset', d), k = $('#wfkey', d);
  k.onsubmit = e => { e.preventDefault(); adDo($('button', k), () => mhFn({do: 'searchkey', key: k.key.value}), 'The key works and is saved.'); };
  if (f) { f.onsubmit = e => { e.preventDefault(); adDo($('button', f), () => Cloud.rpc('admin_find_set', {p_person: +f.person.value, p_all: +f.all.value}), 'Saved.'); }; $('[data-gone]', f).onclick = e => { if (confirm('Remove the search key?')) adDo(e.target, () => Cloud.rpc('admin_find_forget'), 'Removed.'); }; }
}

/* Admin > AI: which websites, and which of them may be listed */
async function adBoards(box){
  const S = await Cloud.rpc('admin_boards'); if (!box.isConnected) return; const d = document.createElement('section');
  const form = s => `<form class="acf card block" data-b="${esc(s.id)}">${s.id ? `<div class="row"><b>${esc(s.name)}</b><span class="small muted">${s.listed ? `${clS(+s.files, 'file')} from ${clS(+s.pages, 'page')}${+s.left ? `, ${clS(+s.left, 'page')} still to read` : ''}${+s.refused ? `, ${clS(+s.refused, 'page')} the site keeps closed` : ''}${+s.broken ? `, ${clS(+s.broken, 'page')} didn't open` : ''}${s.read_at ? `. Last read ${esc(new Date(s.read_at).toLocaleDateString())}` : ''}` : 'Only its links are shown'}</span></div>` : '<b>Add a board or exam</b>'}
      ${s.id ? '<details class="mk-peek"><summary>Change</summary>' : ''}<label class="f"><span>Name</span><input class="inp" name="name" maxlength="60" value="${esc(s.name)}" required></label>
      <label class="f"><span>Shown when the board or subject has one of these words, with commas between them</span><input class="inp" name="words" value="${esc(s.words.join(', '))}" required></label>
      <label class="f"><span>Official pages, one on each line: name | address</span><textarea class="inp" name="links" rows="3" required placeholder="Sample papers | https://...">${esc(s.links.map(l => `${l.t} | ${l.u}`).join('\n'))}</textarea></label>
      <label class="f"><span>A tip for people <i class="opt-tag">optional</i></span><input class="inp" name="note" maxlength="300" value="${esc(s.note)}"></label>
      <label class="toggle"><input type="checkbox" name="listed" ${s.listed ? 'checked' : ''}><span><b>List its files</b><small>Reads these pages and the ones they lead to once a week, and keeps names and links only. Read the website's terms first: tick this only if they don't forbid it. College Board's do.</small></span></label>
      <div class="row"><button class="btn sm">Save</button>${s.id ? `${s.listed ? '<button type="button" class="btn sm ghost" data-read>Read it again now</button>' : ''}<button type="button" class="btn sm ghost" data-gone>Remove</button>` : ''}</div>${s.id ? '</details>' : ''}</form>`;
  d.innerHTML = `<h2>Official websites</h2><p class="small muted">Where the Files step in Make a module finds syllabuses and sample papers.</p>${S.map(form).join('')}${form({id: '', name: '', words: [], links: [], note: '', listed: false})}`;
  box.appendChild(d);
  $$('form', d).forEach(f => { const id = f.dataset.b, b = $('button.btn:not([type])', f);
    f.onsubmit = e => { e.preventDefault(); const links = f.links.value.split('\n').map(x => x.trim()).filter(Boolean).map(x => { const i = x.lastIndexOf('|'); return {t: x.slice(0, i).trim(), u: x.slice(i + 1).trim()}; });
      adDo(b, () => Cloud.rpc('admin_board_set', {p_id: id || slug(f.name.value).slice(0, 30), p_name: f.name.value, p_words: f.words.value.split(',').map(x => x.trim()).filter(Boolean), p_links: links, p_listed: f.listed.checked, p_note: f.note.value}), 'Saved.'); };
    const r = $('[data-read]', f), g = $('[data-gone]', f); if (r) r.onclick = () => adDo(r, () => Cloud.rpc('admin_board_read', {p_id: id}), 'Reading it now. This takes a few minutes.'); if (g) g.onclick = () => { if (confirm('Remove this website and its list?')) adDo(g, () => Cloud.rpc('admin_board_forget', {p_id: id}), 'Removed.'); }; });
}
