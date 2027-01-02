/* ---------- make a module here ----------
   The other way to finish the Make a module steps: zeroBloat's server writes it with the AI companies the admin added keys for
   (supabase/functions/maker). This file only draws: the choice in the last step, the page where it's written, and the admin's part.
   Finished lessons go into the library as they arrive, so they can be opened while the rest is still being made. */
const MH = {st: null, run: null, w: null, files: [], err: '', note: '', busy: false, timer: null, taking: false};
const AICO = {google: ['Google', 'Gemini, free key', 'https://aistudio.google.com/apikey'], anthropic: ['Anthropic', 'Claude, paid', 'https://platform.claude.com/settings/keys'], openai: ['OpenAI', 'GPT, paid', 'https://platform.openai.com/api-keys'], groq: ['Groq', 'open models, free key', 'https://console.groq.com/keys'], other: ['Another service', 'anything that works like OpenAI', '']};
const mhCan = () => !!Cloud.uid() && online();
const mhFn = body => Cloud.send('/functions/v1/maker', {auth: true, body});
const mhGot = () => prefs.mkRuns = prefs.mkRuns || {};   // run -> {id: the module here, n: lessons already in, done}
const mhScope = a => a.scope === 'some' ? a.chapters.split('\n').map(x => x.trim()).filter(Boolean) : [];
const mhOn = () => /^#\/make(\/|$)/.test(location.hash) && MK.a && MK.a.how === 'here';
const mhAt = () => /^#\/making(\/|$)/.test(location.hash), mhOne = () => (/^#\/making\/([\w-]+)/.exec(location.hash) || [])[1] || '';   // the page of everything being made, and of one
const mhTime = t => new Date(t).toLocaleString([], {weekday: 'short', hour: 'numeric', minute: '2-digit'});
async function mhLoad(){ if (!mhCan()) return; if (MH.uid !== Cloud.uid()) Object.assign(MH, {st: null, run: '', w: null, files: MH.uid ? [] : MH.files, uid: Cloud.uid()}); try { MH.st = await Cloud.rpc('maker_state'); MH.err = ''; MH.at = Date.now(); } catch(e) { MH.err = e.message; } }

/* the choice, and what's needed for it, in the last step */
const HOWS = {ext: ['Use your own AI', 'Paste one message into Claude Pro or another strong AI you already use.'], here: ['Let zeroBloat make it', 'The simplest. Nothing to copy, and it\'s written in front of you.']};
/* what a card says, the steps, and the paragraph to read. {word} is what they click to go on */
const HOWTO = {
  ext: {who: 'You have Claude Pro or another good AI plan', need: 'An AI account and about 5 minutes of copying and pasting', q: 'Best, with a strong AI', cap: 'Your AI\'s own limits',
    steps: ['Click the word below. zeroBloat writes one long message for you, called a <b>prompt</b>.', 'Copy it and paste it into your AI, like any other message.', 'Wait while it looks up the syllabus and writes.', 'Download the file it makes and add it here.'],
    read: 'Your AI does the writing, so the module is as good as the AI you use. A strong one, such as Claude Pro, can look up the syllabus and past papers itself and writes the best modules. A free plan often stops half-way, and then you {wait} for its limit to reset and type “continue”. Every AI makes mistakes, so check anything that looks wrong with your book or teacher.'},
  here: {who: 'You\'re new to this, or have no AI account', need: 'Your syllabus and a list of chapters', q: 'Good for learning and practice, with simpler lessons', cap: '',
    steps: ['Give it the syllabus: paste it, or add the PDF.', 'Click the word below. Writing starts at once.', 'Watch it, open each lesson when it\'s finished, or close the page.', 'The finished module is in your library by itself.'],
    read: 'zeroBloat writes the module on its own server with the AI keys it has. This is the easiest way and the most limited one. It works from the syllabus and the files you give it and doesn\'t search the web, so real past questions come only from papers you add. The answers are worked out a second time to {check} them, but an AI can still be wrong. If the day\'s limit runs out in the middle, your work is saved and it goes on by itself later.'}};
const mkRead = a => !!(prefs.mkRead || {})[a.how];   // read once for each way, then it's only there to open again
function mhStep(a){
  const s = MH.uid === Cloud.uid() ? MH.st : null, cap = s && s.on ? s.first && s.own ? 'Your own key\'s limit' : s.ai.length ? `${clS(s.day, 'chapter')} a day. You have ${s.left} left today.` : s.own ? 'Your own key\'s limit' : 'Add your own key to use it' : s ? 'Switched off right now' : 'A few chapters a day';
  const H = HOWTO[a.how], para = H.read.replace(/\{(\w+)\}/, '<button type="button" class="mk-word" data-mk="word">$1</button>'), word = /\{(\w+)\}/.exec(H.read)[1];
  return `<div class="choices mk-ways" role="group" aria-label="Who should write it">${Object.entries(HOWS).map(([k, [t, d]]) => `<button type="button" class="choice${k === a.how ? ' on' : ''}" data-pick="how" data-v="${k}" aria-pressed="${k === a.how}"><b>${t}</b><span>${d}</span><span class="mk-facts"><span><i>For you if</i>${HOWTO[k].who}</span><span><i>You need</i>${HOWTO[k].need}</span><span><i>Quality</i>${HOWTO[k].q}</span><span><i>Limit</i>${esc(HOWTO[k].cap || cap)}</span></span></button>`).join('')}</div>
    <h3>${HOWS[a.how][0]}, step by step</h3><ol class="mh-steps">${H.steps.map(x => `<li>${x}</li>`).join('')}</ol>
    ${a.how === 'here' ? `<div id="mh">${mhSetup(a)}</div><div id="mhown">${mhOwn()}</div>` : ''}
    ${mkRead(a) ? `<details class="mk-peek"><summary>Read about this way again</summary><p>${H.read.replace(/[{}]/g, '')}</p></details>` : `<div class="mk-read"><b>Read this first</b><p>${para}</p><p>When you've read it, click the word <b>${word}</b> in the paragraph above to go on.</p></div>`}`;
}
function mhSetup(a){
  if (MH.uid && MH.uid !== Cloud.uid()) Object.assign(MH, {st: null, run: '', w: null, files: [], uid: ''});   // somebody else signed in
  if (!Cloud.uid()) return '<p class="note">Sign in first. <a href="#/account">Sign in or make an account</a>.</p>';
  if (!online()) return '<p class="note">This needs the internet.</p>';
  const s = MH.st; if (!s) return `<p class="muted">${esc(MH.err || 'Checking…')}</p>`;
  if (!s.on) return '<p class="note">Making modules here is switched off right now. Copying to an outside AI works.</p>';
  if (!s.ai.length && !s.own) return '<p class="note">zeroBloat has no AI for you right now. Add your own key below, or copy it to an outside AI.</p>';
  const n = mhScope(a).length, max = mhMax(s, a), own = s.own && (s.first || !s.ai.length || Math.max(1, n) * mhCost(a) > s.left), A = own ? s.mine.filter(k => !k.problem).map(k => k.provider) : s.ai, line = s.runs.filter(r => r.state === 'waiting').length;
  const who = own ? 'It starts as soon as you press the button, with your own key. zeroBloat\'s daily limit doesn\'t count.' : max ? `It starts as soon as you press the button.${mhCost(a) > 1 ? ` Explorer mode writes about twice as much, so each chapter counts as ${mhCost(a)}${n ? `: this module takes ${n * mhCost(a)} of the ${s.left} you have left today` : ''}.` : ''} You can make ${clS(max, 'more chapter')} today, in one module or several.${line ? ` You have ${line} being made.` : ''}` : s.left ? `Each chapter in Explorer mode counts as ${mhCost(a)}, and you have ${s.left} left today. <button type="button" class="btn sm" data-go="2">Pick another style</button>` : `You've made today's ${clS(s.day, 'chapter')}. Come back after ${esc(mhTime(s.reset))}, add your own key below, or copy it to an outside AI.`;
  const F = MH.files, syl = mhSyl(a) || F.some(f => f.kind === 'syllabus');
  return `<p class="hint">${who}</p>
    ${!max || (n && n <= max) ? '' : `<p class="note">${n ? `That's ${n} chapters. ${max === 1 ? 'One is' : max + ' are'} the most right now.` : `Say which ${max === 1 ? 'chapter' : 'chapters'} it should cover${max > 1 ? `, up to ${max}` : ''}.`} <button type="button" class="btn sm" data-go="0">Change what it covers</button></p>`}
    <div id="mh-have"></div>
    <div class="mh-files"><b>${syl ? 'Syllabus: ' + (F.some(f => f.kind === 'syllabus') ? 'in your files' : (a.syl || '').trim() ? 'pasted' : 'your own list of topics') : 'It needs the syllabus'}</b><span class="small muted">${F.length ? `${clS(F.length, 'file')} added. Real exam questions come only from papers in them.` : 'No files added. Real exam questions come only from papers you add.'}</span><button type="button" class="btn sm" data-go="1">${F.length ? 'Change files' : '＋ Add files'}</button><button type="button" class="btn sm ghost" data-go="3">Paste the syllabus</button></div>
    ${F.map(mhCheck).join('')}
    <p class="small muted">Your subject, syllabus and files are sent to ${esc(A.map(x => AICO[x][0]).join(', ').replace(/, ([^,]*)$/, ' or $1'))}, and on free plans people there may read them. Don't add anything private. An AI writes it, so check anything that looks wrong.</p>
    ${(a.syl || '').trim() || F.some(f => f.kind === 'syllabus') ? '' : `<label class="check"><input type="checkbox" data-c="own" ${a.own ? 'checked' : ''}><span>There's no official syllabus. Use my list of topics.</span></label>`}`;
}
const mhCost = a => styleOf(a.style, a.ownStyle).cost || 1;
const mhMax = (s, a) => s.own ? 10 : s.ai.length ? Math.min(10, Math.floor(s.left / mhCost(a))) : 0;   // how many chapters the next module can have
const mhPaint = () => { const b = $('#mh'); if (b && mhOn()) { b.innerHTML = mhSetup(MK.a); mhCheckWire(b); mhHave(MK.a); const o = $('#mhown'), h = mhOwn(); if (o && o._h !== h) { const open = o.querySelector('details[open]'); o.innerHTML = o._h = h; if (open && $('details', o)) $('details', o).open = true; mhOwnWire(o); } } };
/* a key of one's own, for one's own modules */
function mhOwn(){
  const s = MH.st; if (!s || !s.on || !Cloud.uid()) return '';
  return `<details class="mk-peek mhkeys" ${s.mine.length || mhMax(s, MK.a) ? '' : 'open'}><summary>${s.mine.length ? `Your own ${s.mine.length > 1 ? 'keys' : 'key'}: ${esc(s.mine.map(k => AICO[k.provider][0]).join(', '))}` : 'Use your own key, so you don\'t get blocked'}</summary>
    <p class="small muted">It makes only your modules, when zeroBloat's limit runs out. It's encrypted, nobody can see it again, and you can delete it any time. If your key costs money, you pay that company.</p>
    ${s.mine.map(k => `<div class="row"><span><b>${esc(AICO[k.provider][0])}</b> <span class="small muted">ending in ${esc(k.tail)}${k.month == null ? '' : `, $${(+k.spent).toFixed(2)} of $${(+k.month).toFixed(2)} used this month`}</span>${k.problem ? ' <span class="small clwarn">refused, add it again</span>' : ''}</span><button type="button" class="btn sm ghost" data-forget="${esc(k.provider)}">Delete</button></div>`).join('')}
    ${s.mine.length ? `<label class="toggle"><input type="checkbox" id="mhfirst" ${s.first ? 'checked' : ''}><span><b>Use my key first</b><small>Off: zeroBloat's keys come first, and yours when they run out.</small></span></label>` : ''}
    ${mhKeyForm(new Set(s.mine.map(k => k.provider)), s.can || [], MHGOOGLE)}</details>`;
}
function mhOwnWire(o){
  const again = async () => { MH.st = null; await mhLoad(); mhPaint(); }, f = $('form', o); if (!f) return; mhKeyWire(f, true, again);
  const t = $('#mhfirst', o); if (t) t.onchange = async () => { try { await Cloud.rpc('maker_first', {p_on: t.checked}); await again(); } catch(e) { t.checked = !t.checked; toast(e.message, 5000); } };
  $$('[data-forget]', o).forEach(b => b.onclick = async () => { if (!confirm('Delete this key? Modules being made with it wait, or go on with zeroBloat\'s keys.')) return; try { await Cloud.rpc('maker_forget', {p_provider: b.dataset.forget}); toast('Deleted.'); await again(); } catch(e) { toast(e.message, 5000); } });
}
/* how to get Google's free key. Checked in ai.google.dev/gemini-api/docs/api-key and /troubleshoot-ai-studio, December 2026. Only shown to people who may use Google's */
const MHGOOGLE = `<div class="note mhguide" data-google><b>How to get a free Google key</b>
      <p><b>Don't use your school email.</b> It won't work, because Google AI Studio isn't available to school accounts. Use your personal Google account.</p>
      <ol><li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> and sign in with your personal account. If it opens with your school one, switch accounts first.</li>
      <li>Accept Google's terms.</li>
      <li>A key may be there already. If not, press <b>Create API key</b>.</li>
      <li>Copy the whole key and paste it below.</li></ol>
      <p>Don't press <b>Set up billing</b>. Without it the key is free and nothing can be charged. Treat the key like a password and never send it to anyone.</p></div>`;
/* the form for a key, a person's own or the admin's */
const mhKeyForm = (has, can = Object.keys(AICO), guide = '') => `<form class="acf mhadd"><label class="f"><span>Add or replace a key</span><select class="inp" name="provider">${Object.entries(AICO).filter(x => can.includes(x[0])).map(([k, [n, w]]) => `<option value="${k}">${n} (${w})${has.has(k) ? ', replaces the one you have' : ''}</option>`).join('')}</select></label>${can.includes('google') ? guide : ''}<p class="small" data-get></p>
      <label class="f"><span>The key</span><input class="inp" type="password" name="key" autocomplete="off" spellcheck="false" maxlength="400"></label>
      <div data-other hidden><label class="f"><span>Its address</span><input class="inp" name="base" placeholder="https://openrouter.ai/api/v1" autocomplete="off"></label><label class="f"><span>Which model</span><input class="inp" name="model" autocomplete="off"></label><div class="row tcdates"><label>Dollars for a million tokens in<input class="inp" type="number" name="in" min="0" step="0.01" value="0"></label><label>and out<input class="inp" type="number" name="out" min="0" step="0.01" value="0"></label></div></div>
      <label class="toggle"><input type="checkbox" name="free" checked><span><b>It's a free key</b><small>Nothing can be charged to it. Untick it for a key that pays.</small></span></label>
      <label class="f" data-month hidden><span>Dollars a month, at most. It stops there.</span><input class="inp" type="number" name="month" min="0" max="10000" step="0.5" value="5"></label><div class="row"><button class="btn">Save the key</button></div></form>`;
function mhKeyWire(g, own, saved){
  const draw = fresh => { const p = g.provider.value, u = AICO[p][2]; if (fresh) g.free.checked = p === 'google' || p === 'groq'; $('[data-other]', g).hidden = p !== 'other'; $('[data-month]', g).hidden = g.free.checked; const G = $('[data-google]', g); if (G) G.hidden = p !== 'google'; $('[data-get]', g).innerHTML = u && !(G && p === 'google') ? `Get one at <a href="${u}" target="_blank" rel="noopener">${esc(u.slice(8))}</a>.` : ''; };
  g.provider.onchange = () => draw(true); g.free.onchange = () => draw(); draw(true);
  g.onsubmit = async e => { e.preventDefault(); const b = $('button', g); b.disabled = true; try { await mhFn({do: 'key', own, provider: g.provider.value, key: g.key.value, base: g.base.value, model: g.model.value, in: g.in.value, out: g.out.value, month: g.free.checked ? null : +g.month.value}); toast('The key works and is saved.'); await saved(); } catch(x) { toast(x.message, 5000); b.disabled = false; } };
}
/* somebody may have made it already */
async function mhHave(a){
  const box = $('#mh-have'); if (!box) return;
  if (!MKT.rows) try { MKT.rows = await Cloud.send('/rest/v1/modules?visibility=eq.public&hidden=is.false&order=published_at.desc&limit=500&select=id,owner,mid,title,subject,board,class,version,about,chapters,questions,bytes,hash,file,installs,published_at,updated_at,author:profiles!modules_owner_fkey(username)', {auth: true}); MKT.at = Date.now(); } catch(e) { return; }
  const same = MKT.rows.filter(r => slug(r.subject) === slug(a.subject) && slug(r.board) === slug(a.board) && slug(clsName(r.class)) === slug(clsName(a.cls))).slice(0, 4);
  if (box.isConnected && same.length) box.innerHTML = `<p class="note">Already on the <a href="#/market">marketplace</a> for this subject: ${same.map(r => '“' + esc(r.title) + '”').join(', ')}. Look there first.</p>`;
}
const FKINDS = {syllabus: 'Syllabus', sample: 'Sample paper', paper: 'Past paper', scheme: 'Marking scheme', notes: 'Notes or book'}, FMATS = {syllabus: 'syllabus', sample: 'papers', paper: 'papers', scheme: 'schemes', notes: 'notes'}, FMAX = 12e6;
const mhKind = n => /mark(ing)?[ _-]*scheme|answer|solution|\bkey\b/i.test(n) ? 'scheme' : /sylla|scope|curriculum|specification/i.test(n) ? 'syllabus' : /sample|specimen|mock|model[ _-]*paper/i.test(n) ? 'sample' : /paper|pyq|question|\b(19|20)\d\d\b/i.test(n) ? 'paper' : 'notes';
function mhFiles(){
  const F = MH.files, used = F.reduce((n, x) => n + x.data.length, 0);
  return `<div class="mk-dropz" id="mk-dz"><b>Drop your files here</b><span>PDF, photos, Word, PowerPoint or text. Several at once is fine.</span><button type="button" class="btn pri" id="mk-add">＋ Add files</button></div>
    ${F.length ? `<ul class="mh-list">${F.map((f, i) => `<li><span class="mh-fn">${esc(f.name)}</span><select class="inp" data-kindof="${i}" aria-label="What ${esc(f.name)} is">${Object.entries(FKINDS).map(([k, t]) => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select>${f.url && f.is ? `<button type="button" class="btn sm ghost" data-save="${i}" aria-label="Save ${esc(f.name)} on this device">Save a copy</button>` : ''}<button type="button" class="btn sm ghost" data-mh="drop" data-i="${i}" aria-label="Remove ${esc(f.name)}">Remove</button>${mhCheck(f, i)}</li>`).join('')}</ul><p class="small muted">${F.length} of 30 files, ${Math.round(100 * used / FMAX)}% of the room used. zeroBloat guessed what each one is, so change it if it's wrong.</p>` : ''}
    <p class="small muted">They stay on this device until you press the last button. If zeroBloat writes the module, they go to its server only for that and are deleted once they've been read. If you use your own AI, you attach them there yourself, and we remind you.</p>`;
}
/* nobody but the person can say it's the right syllabus, so they open it and say so. Then the next person sees that it was checked. A doubtful paper needs their word too, before its questions get an exam year */
const mhShaky = f => f.kind !== 'syllabus' && f.kind !== 'notes' && !!f.is && !f.is.use;
const mhCheck = (f, i) => f.kind !== 'syllabus' && !mhShaky(f) ? f.is && f.kind !== 'notes' ? `<p class="small muted"><span class="wf-v ${f.is.v}">${esc(f.is.label)}</span> ${esc(f.is.why.join(' '))}</p>` : '' : `${f.is ? `<p class="small muted"><span class="wf-v ${f.is.v}">${esc(f.is.label)}</span> ${esc(f.is.why.join(' '))}</p>` : ''}<label class="check mh-ok"><input type="checkbox" data-okof="${i}" ${f.ok ? 'checked' : ''}><span>${f.url ? `${f.year ? `For the ${f.year} exam, from` : 'From'} <a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(RC.hostOf(f.url))}</a>. ` : ''}${f.kind === 'syllabus' ? 'I opened it, and it\'s the right subject, class and exam year.' : 'I checked it, and it\'s a real paper. Unticked, its questions are used without an exam year.'}</span></label>`;
const mhCheckWire = box => $$('[data-okof]', box).forEach(x => x.onchange = () => { const f = MH.files[+x.dataset.okof]; f.ok = x.checked; if (f.ok && f.url) Cloud.rpc('board_ok', {p_url: f.url}).catch(() => {}); if ($('#mh')) mhPaint(); });
function mhFilesWire(){
  const box = $('#mk-files'), z = $('#mk-dz'), pick = () => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = '.pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.docx,.pptx'; i.onchange = () => mhAdd([...i.files]); i.click(); };
  $('#mk-add').onclick = pick; z.ondragover = e => { e.preventDefault(); z.classList.add('over'); }; z.ondragleave = () => z.classList.remove('over'); z.ondrop = e => { e.preventDefault(); z.classList.remove('over'); mhAdd([...e.dataTransfer.files]); };
  mhCheckWire(box); $$('[data-save]', box).forEach(x => x.onclick = () => { const f = MH.files[+x.dataset.save], a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data), c => c.charCodeAt(0))], {type: f.mime})); a.download = f.name.replace(/[^\p{L}\p{N} ._()-]/gu, ' ') + '.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }); $$('[data-kindof]', box).forEach(x => x.onchange = () => { MH.files[+x.dataset.kindof].kind = x.value; mhFilesDraw(); });
}
function mhFilesDraw(){ for (const f of MH.files) MK.a.mats[FMATS[f.kind]] = true; mkSave(); const b = $('#mk-files'); if (b) { b.innerHTML = mhFiles(); mhFilesWire(); } else if ($('#mh')) mhPaint(); }
const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
function mhSort(){
  const at = f => ['syllabus', 'sample', 'paper', 'scheme', 'notes'].indexOf(f.kind), y = f => f.year || +(/\b(20[0-4]\d)\b/.exec(f.name) || [])[1] || 0; MH.files.sort((a, b) => at(a) - at(b) || y(b) - y(a));
}
/* a PDF somebody drops in is looked at too. One the board's list knows by name keeps its year and source */
function mhLook(name, text){
  const k = ffKnow(name); if (text === null) return k || {}; const is = RC.checkFile(wfWant(MK.a), {text, name, url: ''}, [...MH.files, ...(WF.rows || [])].filter(x => x.text).map(x => ({text: x.text, name: x.name, url: x.url || ''})));
  return {is, text, ...(is.kind !== 'notes' ? {kind: is.kind, year: is.year} : {}), ...(k || {})};
}
async function mhAdd(list){
  const bad = [];
  for (const f of list) {
    const ext = (f.name.split('.').pop() || '').toLowerCase(), name = f.name.replace(/\.[^.]+$/, '').slice(0, 80); let mime = '', data = '', text = null;
    try {
      if (f.size > 40e6) throw new Error('is too big. Keep only the pages you need');
      if (ext === 'pdf') { mime = 'application/pdf'; const buf = await f.arrayBuffer(); data = b64(buf); text = await pdfText(buf); }
      else if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) { mime = 'image/jpeg'; data = await mhPhoto(f); }
      else if (['txt', 'md'].includes(ext)) { mime = 'text/plain'; data = b64(new TextEncoder().encode(await f.text())); }
      else if (['docx', 'pptx'].includes(ext)) { mime = 'text/plain'; data = b64(new TextEncoder().encode(await officeText(await f.arrayBuffer(), ext))); }
      else throw new Error('has to be saved as a PDF first');
      if (!data) throw new Error('is empty');
      if (MH.files.some(x => x.data === data)) throw new Error('is already in the list');
      if (MH.files.length >= 30) throw new Error('doesn\'t fit. 30 files is the most');
      if (MH.files.reduce((n, x) => n + x.data.length, data.length) > FMAX) throw new Error('doesn\'t fit. All files together can be about 9 MB, so keep only the pages you need');
      MH.files.push({name, kind: mhKind(f.name), mime, data, ...(ext === 'pdf' ? mhLook(f.name, text) : {})});
    } catch(e) { bad.push(`“${f.name}” ${/^(is|has|doesn)/.test(e.message) ? e.message : 'couldn\'t be read'}.`); }
  }
  mhSort();   // newest papers first
  const box = $('#ff'); if (box) { box.innerHTML = ffDraw(MK.a); ffWire(box); }
  mhFilesDraw(); if (bad.length) toast(bad.slice(0, 3).join(' '), 7000);
}
/* a phone photo is far bigger than an AI needs to read it */
async function mhPhoto(f){
  const im = await createImageBitmap(f), k = Math.min(1, 1800 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); im.close(); return c.toDataURL('image/jpeg', .82).split(',')[1];
}
/* the words in a Word or PowerPoint file, which is a zip of XML */
async function officeText(buf, ext){
  const v = new DataView(buf), u = new Uint8Array(buf); let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('couldn\'t be read');
  const want = ext === 'docx' ? /^word\/document\.xml$/ : /^ppt\/slides\/slide(\d+)\.xml$/, parts = []; let p = v.getUint32(e + 16, true), left = 3e7;
  for (let n = v.getUint16(e + 10, true); n--;) {
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)), m = want.exec(name); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); if (!m) continue;
    const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u.subarray(from, from + size), rd = (how ? new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')) : new Blob([raw]).stream()).getReader(), out = [];
    for (;;) { const {done, value} = await rd.read(); if (done) break; if ((left -= value.length) < 0) { rd.cancel(); throw new Error('is too big. Keep only the pages you need'); } out.push(value); }   // a zip can unpack to far more than its own size
    const d = new DOMParser().parseFromString(await new Blob(out).text(), 'application/xml'); parts.push([+m[1] || 0, [...d.getElementsByTagNameNS('*', 'p')].map(x => [...x.getElementsByTagNameNS('*', 't')].map(t => t.textContent).join('')).filter(Boolean).join('\n')]);
  }
  return parts.sort((a, b) => a[0] - b[0]).map(x => x[1]).join('\n\n').trim();
}
/* the answers, as the server takes them */
const mhSyl = a => (a.syl || '').trim() || (a.own ? a.chapters.trim() : '');   // their own list, when there's no official one
const mhBrief = a => ({board: a.board, cls: a.cls, subject: a.subject, title: (mhScope(a)[0] || a.subject || '').split(':')[0].slice(0, 100), scope: mhScope(a).join('\n'), syllabus: mhSyl(a), own: a.own && !(a.syl || '').trim(), extra: a.extra, lang: a.lang, weak: a.weak, style: a.style, ownStyle: a.style === 'own' ? a.ownStyle : '', voice: a.style === 'plain' ? 'plain' : 'funny', perChapter: GOALS[a.goal][2]});

/* the button at the end of the steps. Gives back what's missing, or starts it */
async function mhGo(a){
  const s = MH.st; if (!Cloud.uid()) return 'Sign in first.'; if (!s) return MH.err || 'One moment, still checking.';
  const n = mhScope(a).length, max = mhMax(s, a); if (!s.on) return 'Making modules here is switched off right now.'; if (!max) return s.ai.length ? 'That\'s all for today. Add your own key to go on.' : 'Add your own key first, or copy it to an outside AI.'; if (!n || n > max) return n ? `List up to ${clS(max, 'chapter')} in the first step.` : 'Say in the first step which chapters to make.';
  if (!mhSyl(a) && !MH.files.some(f => f.kind === 'syllabus')) return 'Add the official syllabus first, or tick that there isn\'t one.';
  if (MH.files.some(f => f.kind === 'syllabus' && !f.ok)) return 'Open the syllabus you added, check that it\'s the right one, and tick the box.';
  if (MH.busy) return ''; MH.busy = true;
  try {
    const id = await Cloud.rpc('maker_start', {p_brief: mhBrief(a), p_files: MH.files.map(f => ({mime: f.mime, data: f.data, kind: f.kind === 'syllabus' || f.kind === 'notes' ? f.kind : 'paper', name: (mhShaky(f) && !f.ok ? 'Unchecked: ' : '') + (f.kind === 'scheme' && !/^Marking scheme/.test(f.name) ? 'Marking scheme: ' + f.name : f.name)}))});
    mhGot()[id] = {id: '', n: 0}; savePrefs(); MH.files = []; MH.st = null; a.chapters = ''; a.scope = 'all'; MK.step = 0; mkSave(); mhKick(id); location.hash = '#/making/' + id;   // the steps are ready for the next one
  } catch(e) { return e.code === '57014' ? 'The server was too slow to save your files, so nothing was started. Press Make it again, or keep only the pages you need.' : e.message; } finally { MH.busy = false; }
  return '';
}
async function mhPress(a){   // big files take a few seconds to send, so the button says so and can't be pressed twice
  const b = $('[data-mk=next]'), say = $('#mk-err'), was = b && b.innerHTML; if (b) { b.disabled = true; b.textContent = MH.files.length ? 'Sending your files…' : 'Starting…'; } if (say) say.textContent = '';
  try { return await mhGo(a); } finally { if (b && b.isConnected) { b.disabled = false; b.innerHTML = was; } }
}
const mhKick = run => mhFn({do: 'go', run}).catch(() => {});   // starts the next turn at once instead of waiting for the server's clock

/* the page where it's written */
const mhIcon = {todo: '○', running: '✎', done: '✓', failed: '!'};
function mhView(){
  const w = MH.w && MH.w.id === mhOne() ? MH.w : null; if (!w && MH.gone === mhOne()) return '<div class="mk-done" id="mhw"><h2>This one isn\'t here any more</h2><div class="row"><a class="btn pri" href="#/making">See what\'s being made</a></div></div>';
  if (!w) return '<div class="mk-done" id="mhw"><h2>Starting…</h2></div>';
  const J = w.jobs, done = J.filter(j => j.state === 'done').length, got = mhGot()[w.id] || {}, m = got.id && realMod(got.id), end = w.state === 'done', bad = w.state === 'failed';
  const why = {day: `The AI models are used up for now. Everything so far is saved, and it carries on by itself after ${esc(mhTime(w.until))}, also with this page closed.`, nokey: 'No AI can work on it right now. It carries on by itself when one can.', busy: 'The AI is busy. It tries again in a few minutes.'}[w.note] || (w.line ? 'It\'s in line and starts by itself.' : '');
  const row = j => { const [by, live] = w.live[j.id] || [j.model, ''], s = j.kind === 'lesson' && j.state === 'done' && m && m.chapters.flatMap(c => c.submodules.map(x => [c, x])).find(([, x]) => ezId(ezTitle(x.title)) === ezId(ezTitle(j.label)));
    return `<li class="mh-${j.state}"><span class="mh-i" aria-hidden="true">${mhIcon[j.state]}</span><div><b>${esc(j.label.replace(/^(Questions \d+ of \d+|Flashcards|Check every answer): .*/, '$1'))}</b>${j.state === 'failed' ? ` <span class="small clwarn">didn't come out right${j.problems && j.problems[0] ? ': ' + esc(j.problems[0]) : ''}</span>` : ''}${j.state === 'running' && by ? ` <span class="small muted">${esc(by)} is writing</span>` : ''}${j.said ? `<div class="small muted">${esc(j.said)}</div>` : ''}${live && j.state === 'running' ? `<div class="mh-live">${esc(live.replace(/^@\w*[ \t]*/gm, '').replace(/^\[[ x]\]/gm, '•').slice(-420))}</div>` : ''}</div>${s ? `<a class="btn sm" href="#/m/${esc(m.id)}/c/${esc(s[0].id)}/${esc(s[1].id)}">Open</a>` : ''}</li>`; };
  const parts = w.plan ? [['Your files', J.filter(j => j.c < 0)], ...w.plan.chapters.map((c, i) => [c.title, J.filter(j => j.c === i)])].filter(x => x[1].length) : [];
  const look = J.filter(j => j.kind === 'check' && j.state === 'done').flatMap(j => j.problems || []).filter(x => x.startsWith('Look at')).map(x => x.replace(/^[^:]*: /, ''));
  return `<div class="mk-done" id="mhw"><span class="mk-n">${esc(w.title)}</span><h2>${end ? 'Your module is ready' : bad ? 'It stopped' : w.plan ? 'Writing your module' : 'Reading the syllabus and planning the lessons'}</h2>
    ${w.plan ? `<div class="mk-bar" role="progressbar" aria-label="How much is done" aria-valuemin="0" aria-valuemax="${J.length}" aria-valuenow="${done}"><i style="width:${J.length ? Math.round(100 * done / J.length) : 2}%"></i></div>` : end || bad || why ? '' : '<div class="mk-bar busy" aria-hidden="true"><i></i></div>'}
    <p class="${bad ? 'mk-err' : 'muted'}" role="status">${end ? `It's in your library. ${look.length ? '' : 'Every question was answered a second time to check the key.'}` : bad ? esc(w.note) : why || (w.plan ? `${done} of ${J.length} pieces done. Open a lesson as soon as it's finished. You can leave: it carries on, and “Being made” at the top brings you back.` : 'This takes a minute or two. You can leave: it carries on.')}</p>
    ${look.length ? `<div class="mk-prob"><b>Check these answers yourself</b><ul>${look.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    <div class="row">${end && m ? `<a class="btn pri" href="#/m/${esc(m.id)}">Open the module</a><button class="btn" data-mh="share" data-id="${esc(w.id)}">Share it on the marketplace</button>` : ''}${bad ? '<button class="btn pri" data-mh="again" data-id="${esc(w.id)}">Carry on</button>' : ''}${end ? '' : '<button class="btn ghost" data-mh="stop" data-id="${esc(w.id)}">Stop and delete it</button>'}<a class="btn ghost" href="#/make">Make another</a></div>
    ${parts.map(([t, js]) => `<h3>${esc(t)}</h3><ul class="mh-jobs">${js.map(row).join('')}</ul>`).join('')}</div>`;
}
/* ---------- everything being made ----------
   One list, the same on every page: a button at the top of zeroBloat, a strip over the steps, and its own page */
const mhQueue = () => MH.st && MH.uid && MH.uid === Cloud.uid() ? MH.st.runs.filter(r => r.state === 'waiting' || r.state === 'failed').sort((a, b) => a.at < b.at ? -1 : 1) : [];
const mhFirst = () => { const Q = mhQueue().filter(r => r.state === 'waiting'); return Q.find(r => new Date(r.until) <= Date.now()) || Q[0]; };   // the server writes one at a time for each person, oldest first
function mhSays(r){
  const w = MH.w && MH.w.id === r.id ? MH.w : null, f = mhFirst(), on = w && w.jobs.find(j => j.state === 'running');
  return r.state === 'failed' ? ['bad', 'It stopped and needs you'] : r.note === 'day' && new Date(r.until) > Date.now() ? ['', `Saved. It carries on after ${mhTime(r.until)}`] : r.note === 'nokey' ? ['', 'Waiting for an AI'] : f && f.id !== r.id || w && w.line ? ['', 'In line. It starts by itself'] : r.note === 'busy' ? ['', 'The AI is busy. It tries again soon'] : ['on', !r.all ? 'Planning the lessons' : on ? 'Now: ' + on.label : 'Writing now'];
}
function mhRow(r, big){
  const [k, say] = mhSays(r), m = realMod((mhGot()[r.id] || {}).id), pc = r.all ? Math.round(100 * r.done / r.all) : 0;
  return `<li class="mh-run ${k}"><a href="#/making/${esc(r.id)}"><b>${esc(r.title)}</b><span class="small muted">${r.all ? `${r.done} of ${r.all} done` : ''}</span><span class="mk-bar${k === 'on' && !r.all ? ' busy' : ''}" role="progressbar" aria-label="How much of ${esc(r.title)} is done" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"><i${k === 'on' && !r.all ? '' : ` style="width:${pc}%"`}></i></span><span class="small mh-say">${esc(say)}</span></a>${big ? `<div class="row"><a class="btn sm" href="#/making/${esc(r.id)}">Watch it</a>${m ? `<a class="btn sm" href="#/m/${esc(m.id)}">Open what's finished</a>` : ''}${r.state === 'failed' ? `<button class="btn sm pri" data-mh="again" data-id="${esc(r.id)}">Carry on</button>` : ''}<span class="spacer"></span><button class="btn sm ghost" data-mh="stop" data-id="${esc(r.id)}">Stop and delete</button></div>` : ''}</li>`;
}
const mhStrip = () => { const Q = mhQueue(); return Q.length ? `<section class="mh-q" aria-label="Being made"><div class="row"><b>Being made</b><span class="spacer"></span><a class="small" href="#/making">See all</a></div><ul>${Q.map(r => mhRow(r)).join('')}</ul></section>` : ''; };
function mhList(){
  if (!Cloud.uid()) return '<p class="note">Sign in first. <a href="#/account">Sign in or make an account</a>.</p>'; if (!online()) return '<p class="note">You\'re offline. Modules being made carry on without you.</p>';
  if (!MH.st || MH.uid !== Cloud.uid()) return `<p class="muted">${esc(MH.err || 'Checking…')}</p>`;
  const Q = mhQueue(), D = MH.st.runs.filter(r => r.state === 'done').slice(0, 10);
  return `${Q.length ? `<ul class="mh-big">${Q.map(r => mhRow(r, true)).join('')}</ul>` : '<div class="empty">Nothing is being made right now.</div>'}
    ${D.length ? `<h2>Finished</h2><ul class="mh-done-l">${D.map(r => { const m = realMod((mhGot()[r.id] || {}).id); return `<li class="row"><b>${esc(r.title)}</b><span class="small muted">${esc(mhTime(r.at))}</span><span class="spacer"></span><a class="btn sm" href="${m ? '#/m/' + esc(m.id) : '#/making/' + esc(r.id)}">Open</a></li>`; }).join('')}</ul>` : ''}`;
}
function viewMaking(id){
  crumbs(id ? [['Library', '#/'], ['Being made', '#/making'], ['One module']] : [['Library', '#/'], ['Being made']]); MH.gone = '';
  app().innerHTML = id ? `<div class="maker"><p><a href="#/making">◂ Everything being made</a></p><section class="mk-card">${mhView()}</section></div>` : `<div class="maker"><header class="mk-h"><h1>Being made</h1><p class="lead">Your modules are written one after another on zeroBloat's server. You can leave or close the tab, and finished lessons go into your library.</p><div class="row"><a class="btn pri" href="#/make">＋ Make another</a></div></header><div id="mhl">${mhList()}</div></div>`;
  app().onclick = e => { const h = e.target.closest('[data-mh]'); if (h) mhClick(h); }; mhWatch(true);
}
function mhDraw(){
  const set = (q, html) => { const b = $(q); if (b && b._h !== html && !b.matches(':active')) b.innerHTML = b._h = html; }, Q = mhQueue(), p = $('#mkq');
  if (p) { p.hidden = !Q.length; const bad = Q.some(r => r.state === 'failed'); p.classList.toggle('bad', bad); set('#mkq', Q.length ? `<span aria-hidden="true">✎</span> ${Q.length}<span class="mkq-t"> being made</span>` : ''); p.setAttribute('aria-label', `${clS(Q.length, 'module')} being made${bad ? ', one needs you' : ''}`); }
  set('#mhq', mhStrip()); if (mhAt() && !mhOne()) set('#mhl', mhList());
  const b = mhOne() && $('#mhw'), html = b && mhView(); if (b && b._h !== html && !b.matches(':active')) { const at = b.contains(document.activeElement) && document.activeElement, q = at && (at.dataset.mh ? `[data-mh=${at.dataset.mh}]` : at.href ? `a[href="${at.getAttribute('href')}"]` : ''); b.outerHTML = html; $('#mhw')._h = html; const f = q && $('#mhw ' + q); if (f) f.focus({preventScroll: true}); }   // not under a finger, and the keyboard keeps its place
}
/* asks the server what's new while something is being made, on any page: the one on screen, or else the one being written */
async function mhWatch(fresh){
  clearTimeout(MH.timer); const turn = MH.turn = (MH.turn || 0) + 1, old = () => turn !== MH.turn, near = !document.hidden && (mhAt() || /^#\/make/.test(location.hash)), later = ms => { MH.timer = setTimeout(mhWatch, ms); };
  if (!mhCan()) { mhDraw(); return mhIdle(); }
  if (fresh || !MH.st || MH.uid !== Cloud.uid() || Date.now() - MH.at > (near ? 8000 : 25000)) { await mhLoad(); if (old()) return; await mhCatch(); if (old()) return; }
  if (!MH.st) { mhDraw(); if (mhAt()) later(10000); else mhIdle(60000); return; }
  const first = mhFirst(), run = mhOne() || (first ? first.id : ''); if (MH.run !== run) { MH.run = run; MH.w = null; } mhDraw(); if (!run) return mhIdle();
  let w; try { w = await Cloud.rpc('maker_watch', {p_run: run}); } catch(e) { if (!old()) later(8000); return; } if (old()) return;
  if (!w) { MH.w = null; MH.gone = run; mhDraw(); if (first) later(10000); else mhIdle(); return; }
  MH.w = w; const r = MH.st.runs.find(x => x.id === run); if (r) Object.assign(r, {done: w.jobs.filter(j => j.state === 'done').length, all: w.jobs.length, note: w.note, until: w.until});
  try { await mhTake(w); } catch(e) { console.warn('module not added yet', e); } if (old()) return; mhDraw();
  if (r && r.state !== w.state) return mhWatch(true);   // finished or stopped: on to the next one
  const go = w.state === 'waiting' && (w.busy || w.ready) && !w.line; if (go && !w.busy) mhKick(run);
  if (go || first) later(go ? near ? 2500 : 10000 : w.line || near ? 8000 : 30000); else mhIdle();
}
/* nothing to ask about: only look, without the internet, whether somebody signed in or the connection is back */
const mhIdle = (ms = 5000) => { MH.timer = setTimeout(() => mhCan() && (MH.uid !== Cloud.uid() || !MH.st) ? mhWatch(true) : mhIdle(), ms); };
/* the others: something finished in one that isn't on screen */
async function mhCatch(){
  if (!MH.st) return; const G = mhGot(); for (const id of Object.keys(G)) if (!MH.st.runs.some(r => r.id === id)) delete G[id];
  for (const r of MH.st.runs) { const g = G[r.id]; if (!g || g.done || r.id === MH.run || !(r.state === 'done' || r.done > (g.s || 0))) continue; try { const w = await Cloud.rpc('maker_watch', {p_run: r.id}); if (w) await mhTake(w); g.s = r.done; } catch(e) { /* next time */ } }
}
/* what's finished goes into the library: lessons, cards and terms as they come, questions once their answers are checked */
async function mhTake(w){
  const G = mhGot(), g = G[w.id] = G[w.id] || {id: '', n: 0}, n = w.jobs.filter(j => (j.kind === 'lesson' || j.kind === 'cards') && j.state === 'done').length, end = w.state === 'done';
  if (MH.taking || g.done || (!end && n <= g.n) || (g.id && !realMod(g.id) && g.n)) return;   // the last one: they removed it from the library, so it stays out
  MH.taking = true;
  try {
    let text = await Cloud.rpc('maker_text', {p_run: w.id}); if (!text) return;
    if (!g.id) { const b = slug([w.brief.board, w.brief.cls, w.brief.subject, w.brief.title].join(' ')).slice(0, 80) || 'my-module'; let id = b, k = 2; while (realMod(id)) id = b + '-' + k++; g.id = id; }
    if (end) text = await mhTry(text);
    const keep = prefs.mkPlan, R = parseEasy(text, {}), M = R.module; prefs.mkPlan = null; try { M.id = g.id; finishEasy(R); } finally { prefs.mkPlan = keep; }
    M.title = w.brief.title || M.subject; M.version = String(Date.now()); M.part = 1; if (M.chapters.length) { addModule(safeModule(M), false, true); await saveModules(); modulesChanged(); }
    g.n = n; if (end) g.done = 1; savePrefs(); if (end && !mhAt()) toast(`“${w.title}” is ready. It's in your library.`, 5000);
  } finally { MH.taking = false; }
}
/* runs each interactive for a moment in the same locked frame lessons use. One that breaks is left out, with its question */
async function mhTry(text){
  const L = text.split('\n'), out = [], P = []; let i = 0;   // P: runs of lines, [lines, is it an interactive]
  while (i < L.length) {
    let j = i + 1; const w = /^@interactive\b/.test(L[i]); while (j < L.length && (w ? !/^@(screen|text|lesson|chapter|card|term|q|end)\b/.test(L[j]) : !/^@interactive\b/.test(L[j]))) j++;
    P.push([L.slice(i, j), w]); i = j;
  }
  const W = P.filter(p => p[1]); for (let n = 0; n < W.length; n += 6) await Promise.all(W.slice(n, n + 6).map(async p => { p[2] = await mhWorks(p[0].slice(1).join('\n')); }));   // six at a time
  for (const [l, w, good] of P) if (!w || good) out.push(...l); else { let k = out.length - 1; while (k > 0 && !/^@screen\b/.test(out[k])) k--; out.length = k; }
  return out.join('\n');
}
function mhWorks(html){
  return new Promise(ok => {
    const f = document.createElement('iframe'), key = Math.random().toString(36).slice(2); let good = false, bad = false; f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.style.cssText = 'position:fixed;left:-9999px;width:360px;height:460px';
    const on = e => { if (e.source !== f.contentWindow || !e.data || e.data.key !== key) return; if (e.data.err) bad = true; if (e.data.h != null) good = e.data.h >= 40; }; addEventListener('message', on);
    f.srcdoc = ifDoc(`<script>addEventListener('error',()=>parent.postMessage({key:'${key}',err:1},'*'));addEventListener('load',()=>setTimeout(()=>{try{document.querySelectorAll('input[type=range]').forEach(i=>{i.value=i.max;i.dispatchEvent(new Event('input',{bubbles:true}))});document.querySelectorAll('button').forEach(b=>b.click())}catch(e){parent.postMessage({key:'${key}',err:1},'*')}setTimeout(()=>parent.postMessage({key:'${key}',h:document.body.scrollHeight},'*'),200)},300))<\/script>${html}`);
    document.body.appendChild(f); setTimeout(() => { removeEventListener('message', on); f.remove(); ok(good && !bad); }, 1600);
  });
}
async function mhClick(b){
  const k = b.dataset.mh, id = b.dataset.id, d = async (fn, say) => { b.disabled = true; try { await fn(); if (say) toast(say); } catch(e) { toast(e.message, 5000); } b.disabled = false; };
  if (k === 'drop') { MH.files.splice(+b.dataset.i, 1); return mhFilesDraw(); }
  if (k === 'share') { const m = realMod((mhGot()[id] || {}).id); if (m) return d(async () => { if (!m._cloud || !m._cloud.id) await Cloud.upload(m); mkPublish(m); }); }
  if (k === 'stop') { if (!confirm('Stop making it? Lessons already in your library stay there.')) return; return d(async () => { await Cloud.rpc('maker_stop', {p_run: id}); if (mhOne()) location.hash = '#/making'; else await mhWatch(true); }); }
  if (k === 'again') return d(async () => { await Cloud.rpc('maker_again', {p_run: id}); mhKick(id); await mhWatch(true); });
}
/* opened zeroBloat again: pick up what was finished meanwhile, and show what's still being made */
const mhStart = () => mhWatch(true);
/* the admin's part, in Admin > AI */
const MHJOBS = {lesson: 'Lessons', questions: 'Questions and solutions', widget: 'Interactives', plan: 'The plan', judge: 'Settling doubtful answers', light: 'Checks and small repairs'};
const MHMODELS = {google: {'gemini-helium': 'Gemini Helium', 'gemini-4-hydrogen': 'Gemini 4 Hydrogen', 'gemini-3.8-flash': 'Gemini 3.8 Flash', 'gemini-3.6-flash': 'Gemini 3.6 Flash', 'gemini-3-flash-preview': 'Gemini 3 Flash', 'gemini-3.5-flash-lite': 'Gemini 3.5 Flash Lite', 'gemini-3.1-flash-lite': 'Gemini 3.1 Flash Lite'},
  anthropic: {'claude-sonnet-5-6': 'Claude Sonnet 5.6', 'claude-haiku-5-5': 'Claude Haiku 5.5'}, openai: {'gpt-6.2-sol': 'GPT-6.2 Sol', 'gpt-6.1-terra': 'GPT-6.1 Terra', 'gpt-6-luna': 'GPT-6 Luna'}, groq: {'openai/gpt-oss-120b': 'GPT-OSS 120B on Groq'}};   // the same ids as in supabase/functions/maker/providers.ts
async function adMaker(box){
  const s = await Cloud.rpc('admin_maker'); if (!box.isConnected) return; const d = document.createElement('section'), has = new Set(s.keys.map(k => k.provider)), W = r => { const w = r.stat && r.stat.words || {}; return Object.keys(w).map(k => `${Math.round(w[k].reduce((a, b) => a + b, 0) / w[k].length)} words with ${k} in a request`).join(', '); };
  const models = Object.fromEntries(s.keys.flatMap(k => k.provider === 'other' ? [[k.model, k.model]] : Object.entries(MHMODELS[k.provider]))), key = k => { const out = (k.rest || []).filter(x => x.dead > Date.now()).length;
    return `<div class="card block mhkey" data-p="${esc(k.provider)}"><div class="row"><b>${esc(AICO[k.provider][0])}</b><span class="small muted">ending in ${esc(k.tail)}${k.model ? ', ' + esc(k.model) : ''}</span></div>
      <p class="small">${k.problem ? `<span class="clwarn">Refused:</span> ${esc(k.problem)}` : `${clS(k.requests, 'request')} today${k.month == null ? ', free key' : `, $${(+k.spent).toFixed(2)} of $${(+k.month).toFixed(2)} spent this month`}.${out ? ` ${clS(out, 'model')} used up or missing right now.` : ''}`}</p>${Object.keys(k.models).length ? `<p class="small muted">${Object.entries(k.models).map(([id, n]) => `${esc((MHMODELS[k.provider] || {})[id] || id)}: ${+n}`).join(', ')}</p>` : ''}
      <form class="row">${k.month == null ? '' : `<label class="small">Dollars a month, at most <input class="inp" type="number" name="month" min="0" max="10000" step="0.5" value="${+k.month}"></label>`}<label class="toggle"><input type="checkbox" name="minors" ${k.minors ? 'checked' : ''}><span><b>Also for people marked under 18</b></span></label><button class="btn sm">Save</button><button type="button" class="btn sm ghost" data-out>Remove</button></form></div>`; };
  d.innerHTML = `<h2>Making modules here</h2><p class="small muted">People finish the Make a module steps and zeroBloat writes it with the keys below. Each job goes to the best model among them. Keys are encrypted and nobody can read them again, you included.</p>
    <form class="acf" id="mhset"><label class="toggle"><input type="checkbox" name="on" ${s.on ? 'checked' : ''}><span><b>Everyone can make modules here</b><small>Turning it off stops everything at the next request. Nothing is lost.</small></span></label>
      <div class="row tcdates"><label>Chapters a day for one person<input class="inp" type="number" name="person" min="0" max="50" value="${s.person_day}"></label><label>Chapters a day for everyone together<input class="inp" type="number" name="all" min="0" max="1000" value="${s.all_day}"></label><label>For an account in its first week<input class="inp" type="number" name="new" min="0" max="50" value="${s.new_day}"></label><label>Most of each free model's day, in %<input class="inp" type="number" name="share" min="1" max="100" value="${s.share}"></label></div>
      <p class="small muted">An Explorer chapter counts as two. The part of a free model's day that's left over stays free for marking and the assistant. People's own keys don't count here. Give one person another limit on their page in <a href="#/admin/people">People</a>.</p>
      ${s.keys.length ? `<details class="mk-peek"><summary>Which model does what</summary><p class="small muted">Automatic picks for you, and moves to another model when one is used up.</p><div class="mhpick">${Object.entries(MHJOBS).map(([k, t]) => `<label class="f"><span>${t}</span><select class="inp" name="p_${k}"><option value="">Automatic</option>${Object.entries(models).map(([id, n]) => `<option value="${esc(id)}" ${s.pick[k] === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`).join('')}</div></details>` : ''}
      <div class="row"><button class="btn pri">Save</button>${s.on ? '<button type="button" class="btn bad" data-halt>Stop everything now</button>' : ''}<span class="small muted">${clS(+s.today, 'chapter')} today, ${clS(+s.made, 'module')} in 30 days, ${clS(+s.owners, 'person has', 'people have')} added their own key</span></div></form>
    ${s.people.length ? `<h3>Today, by person</h3><table class="adlog"><thead><tr><th>Who</th><th>Chapters</th><th>Requests</th></tr></thead><tbody>${s.people.map(p => `<tr><td><a href="#/admin/people/${esc(p.who)}">${esc(p.who)}</a></td><td class="mono">${+p.chapters} of ${+p.limit}</td><td class="mono">${+p.requests}</td></tr>`).join('')}</tbody></table>` : ''}
    <h3>Keys</h3>${s.keys.map(key).join('') || '<p>None yet, so nobody can make modules here.</p>'}
    ${mhKeyForm(has)}
    ${s.runs.length ? `<details class="log"><summary>Latest modules</summary><div class="body"><table class="adlog"><thead><tr><th>Who</th><th>Module</th><th>State</th><th>Requests</th><th>Work</th></tr></thead><tbody>${s.runs.map(r => `<tr><td>${esc(r.who)}</td><td>${esc(r.title)}, ${clS(r.chapters, 'chapter')}</td><td>${esc({waiting: 'Being made', done: 'Done', failed: 'Stopped: ' + r.note, stopped: 'Taken back'}[r.state])}</td><td class="mono">${r.own ? 'own key, ' : ''}${r.requests}${+r.usd ? `, $${(+r.usd).toFixed(2)}` : ''}</td><td class="small">${r.stat ? `${Math.max(1, Math.round(r.stat.secs / 60))} min. ${r.failed} of ${r.all} pieces failed, ${r.stat.redone} written again, ${r.stat.mended} items mended. Lessons: ${esc(W(r))}` : ''}</td></tr>`).join('')}</tbody></table></div></details>` : ''}`;
  const again = () => { d.remove(); adMaker(box); }; box.appendChild(d); const f = $('#mhset', d), g = $('.mhadd', d);
  const halt = $('[data-halt]', f); if (halt) halt.onclick = () => { f.on.checked = false; f.requestSubmit(); setTimeout(() => halt.remove()); };
  f.onsubmit = e => { e.preventDefault(); const pick = {...s.pick}; for (const k of Object.keys(MHJOBS)) if (f['p_' + k]) { if (f['p_' + k].value) pick[k] = f['p_' + k].value; else delete pick[k]; } adDo($('.btn.pri', f), () => Cloud.rpc('admin_maker_set', {p_on: f.on.checked, p_person: +f.person.value, p_all: +f.all.value, p_pick: pick, p_new: +f.new.value, p_share: +f.share.value}), 'Saved.'); };
  mhKeyWire(g, false, again);
  $$('.mhkey', d).forEach(c => { const p = c.dataset.p, q = $('form', c); q.onsubmit = e => { e.preventDefault(); adDo($('.btn', q), () => Cloud.rpc('admin_maker_key', {p_provider: p, p_minors: q.minors.checked, p_month: q.month ? +q.month.value : null}), 'Saved.'); };
    $('[data-out]', c).onclick = async () => { if (!await adAsk(`Remove the ${esc(AICO[p][0])} key?`, '<p>It\'s deleted for good. Modules being made go on with your other keys, or wait.</p>', 'Remove it', true)) return; try { await Cloud.rpc('admin_maker_forget', {p_provider: p}); again(); } catch(x) { toast(x.message, 5000); } }; });
}
