/* ---------- home, settings and the theme picker ---------- */
const DAY = 864e5;
const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
/* Every day you did something: answered a question, finished a lesson or rated a mug card. */
function activityDays(){
  const days = new Map(), add = (t, k) => { if (!t || typeof t !== 'number') return; const d = dayKey(t), o = days.get(d) || {q: 0, read: 0, mug: 0}; o[k]++; days.set(d, o); };
  P.attempts.forEach(a => add(a.ts, 'q'));
  Object.values(P.read || {}).forEach(t => add(t, 'read'));
  Object.values(P.mug || {}).forEach(v => add(v && v.last, 'mug'));
  return days;
}
function streak(days){
  let n = 0, t = Date.now();
  if (!days.has(dayKey(t))) t -= DAY;          // nothing yet today: yesterday still keeps it alive
  while (days.has(dayKey(t))) { n++; t -= DAY; }
  return {n, today: days.has(dayKey(Date.now()))};
}
function lastTouched(){
  let best = null, bt = 0;
  const seen = (mid, t) => { if (t > bt) { bt = t; best = mid; } };
  P.attempts.forEach(a => seen(a.mid, a.ts));
  Object.entries(P.read || {}).forEach(([k, t]) => seen(k.split('/')[0], t));
  if (!best) return null;
  return subjects().find(s => s._mids.includes(best)) || null;
}
function todayCard(subs){
  const days = activityDays(), s = streak(days), td = days.get(dayKey(Date.now())) || {q: 0, read: 0, mug: 0};
  const week = [];
  for (let i = 6; i >= 0; i--) { const t = Date.now() - i * DAY, d = new Date(t); week.push({on: days.has(dayKey(t)), l: 'SMTWTFS'[d.getDay()], today: i === 0}); }
  const wk = P.attempts.filter(a => a.ts > Date.now() - 7 * DAY), acc = wk.length ? pct(wk.reduce((x, a) => x + a.score, 0), wk.length) : null;
  const m = lastTouched() || subs[0], nx = m && nextLesson(m);
  const msg = s.n === 0 ? 'No streak yet. One lesson starts it.' : s.today ? (s.n === 1 ? 'Day one. Come back tomorrow.' : 'Done for today. The streak lives.') : 'Nothing today yet. One question keeps it going.';
  return `<aside class="today" aria-label="Your progress">
    <div class="streak"><span class="flame" aria-hidden="true"></span><div><b>${s.n}</b><span>day streak</span></div></div>
    <p class="small muted">${msg}</p>
    <ol class="week" aria-label="The last 7 days">${week.map(w => `<li class="${w.on ? 'on' : ''}${w.today ? ' now' : ''}" title="${w.on ? 'Studied' : 'Nothing'}"><i></i>${w.l}</li>`).join('')}</ol>
    <dl class="trio"><div><dt>Questions today</dt><dd>${td.q}</dd></div><div><dt>Lessons today</dt><dd>${td.read}</dd></div><div><dt>Right this week</dt><dd>${acc == null ? '–' : acc + '%'}</dd></div></dl>
    ${m ? (nx ? `<a class="btn pri wide" href="#/m/${esc(m.id)}/c/${esc(nx.c.id)}/${esc(nx.s.id)}"><span class="small">Pick up ${esc(m.subject)}</span>${esc(nx.s.title)}</a>`
              : `<a class="btn pri wide" href="#/m/${esc(m.id)}/practice"><span class="small">${esc(m.subject)}: all read</span>Practise a set</a>`) : ''}
  </aside>`;
}
function spine(m){
  const n = m.chapters.length || 1;
  return `<div class="spine" aria-hidden="true">${m.chapters.map((c, i) => `<i style="--cc:${chapColor(i)};--f:${pct(chapterDone(m, c) || 0, 1)}%"></i>`).join('')}</div>`;
}
function viewHome(){
  crumbs([['Library']]);
  const subs = subjects().slice().sort((a,b) => String(a.class).localeCompare(String(b.class), undefined, {numeric: true}) || a.subject.localeCompare(b.subject));
  let h = `<section class="hello${subs.length ? '' : ' solo'}"><div class="hello-l">${LOGO}
    <p class="tag">Learn it, skip the fluff. Drag the curves, mug up the exact words, and practise until you stop second-guessing. ${Cloud.uid() ? 'Everything you do is saved to your account, and it still works when the internet doesn\'t.' : 'It works offline with no account. Sign in if you want it on every device.'}</p>
    <div class="acts"><a class="btn pri" href="#/make">✎ Make a module</a><button class="btn" data-act="import">＋ Add a module file</button><a class="btn" href="#/market" data-online>⌕ Browse modules</a><button class="btn ghost" data-act="restore">↥ Restore backup</button><button class="btn ghost" data-act="export">↧ Export backup</button></div></div>
    ${subs.length ? todayCard(subs) : ''}</section>`;
  h += homeClasses();
  if (!subs.length) h += `<section class="starter"><h2>Get your first subject in</h2><div class="starts">
      <a class="start" href="#/make"><b>Build one with AI</b><span>Answer a few questions about your class and subject. You get one prompt to paste into Claude, ChatGPT or Gemini.</span></a>
      <a class="start" href="#/market" data-online><b>Browse the marketplace</b><span>Modules other people made and shared.</span></a>
      <button class="start" data-act="import"><b>I have a module file</b><span>A <code>.zbmod.json</code> from a friend or a teacher.</span></button>
      <button class="start" data-act="restore"><b>Restore a backup</b><span>A <code>.zerobloat</code> file, or a <code>.blackbook</code> save.</span></button></div></section>`;
  const byClass = {};
  subs.forEach(m => { const k = [m.board, clsName(m.class)].filter(Boolean).join(' · ') || 'Other'; (byClass[k] = byClass[k] || []).push(m); });
  Object.entries(byClass).forEach(([k, list]) => {
    h += `<div class="shelf"><h2 class="shelf-h">${esc(k)}</h2><div class="subjects">` + list.map(m => {
      const ov = subjDone(m), nx = nextLesson(m), qn = m.chapters.reduce((s,c) => s + c.questions.length, 0);
      return `<article class="subj">${spine(m)}<div class="subj-b"><a class="subj-main" href="#/m/${esc(m.id)}"><h3>${esc(m.subject)}</h3>
        <div class="small muted">${levelCount(m)}${qn ? ` · ${nOf(qn, 'question')}` : ''}</div>${etaTag(lessonTimes(m, m.chapters), true)}</a>
        <div class="subj-pct"><div class="bar"><i style="width:${pct(ov,1)}%"></i></div><span class="mono small">${pct(ov,1)}%</span></div>
        <ol class="subj-ch fscroll">${unitGroups(m).map(u => (u.name && unitGroups(m).length > 1 ? `<li class="un" title="${esc(u.name)}">${u.label ? `<b>${esc(u.label)}</b> ` : ''}${inline(u.name)}</li>` : '') + u.chapters.map(([c, i]) => { const cm = chapterDone(m, c); return `<li style="--cc:${chapColor(i)}"><a href="#/m/${esc(m.id)}/c/${esc(c.id)}"><span class="cdot"></span>${esc(c.title)}<span class="spacer"></span><span class="mono small dim">${cm == null ? '' : pct(cm,1) + '%'}</span></a></li>`; }).join('')).join('')}</ol>
        ${nx ? `<a class="btn sm pri" href="#/m/${esc(m.id)}/c/${esc(nx.c.id)}/${esc(nx.s.id)}">Continue: ${esc(nx.s.title)} ▸</a>` : `<a class="btn sm" href="#/m/${esc(m.id)}/practice">Everything read. Go practise ▸</a>`}</div></article>`;
    }).join('') + '</div></div>';
  });
  h += `<div class="drop" id="drop">Drop a module, backup, dictionary or .zim file here, or click to pick one</div>
    <p class="small dim foot">zeroBloat ${APP_VERSION}. ${Cloud.uid() ? 'Saved to your account.' : DB.persistent() ? 'Saved in this browser. Export a backup now and then, because clearing browser data wipes it.' : 'Storage is blocked here, so progress is lost when you close this tab. Export a backup before closing.'}</p>`;
  app().innerHTML = h;
  bindDrop($('#drop'));
}

/* ---------- themes ---------- */
const STYLE_NAMES = {chalk: 'Chalk', paper: 'Paper', pop: 'Pop art', glow: 'Neon glow', rice: 'Terminal', brutal: 'Brutal', graph: 'Graph paper'};
function themeCard(t, cur){
  const c = t.c;
  return `<button class="theme" data-theme="${esc(t.id)}" data-st="${esc(t.style)}" aria-pressed="${t.id === cur}" style="--tb:${c.bg};--tc:${c.card};--tl:${c.line};--tt:${c.text};--tm:${c.muted};--ta:${c.acc};--ta2:${c.acc2};--to:${c['on-acc']};--tr:${t.r};--tf:${t.display.replace(/"/g, "'")}">
    <span class="tp"><span class="tp-logo">${t.style === 'rice' ? '❯ ' : ''}zero<b>Bloat</b></span><span class="tp-card"><i style="background:${c.c1}"></i><i style="background:${c.c2}"></i><i style="background:${c.c3}"></i><i style="background:${c.c4}"></i><i style="background:${c.c5}"></i></span><span class="tp-btn">Start</span></span>
    <span class="tn"><b>${esc(t.name)}</b><small>${esc(STYLE_NAMES[t.style] || '')} · ${esc(t.blurb || '')}</small></span>${t.group === 'Yours' ? `<span class="tdel" data-deltheme="${esc(t.id)}" title="Delete this theme">✕</span>` : ''}</button>`;
}
function modeSwitch(){
  const m = window.ZBT.mode();
  return `<div class="seg modesw" role="group" aria-label="Dark or light">${[['auto', 'As designed'], ['dark', '☾ Dark'], ['light', '☀ Light']].map(([k, l]) => `<button class="btn sm${m === k ? ' on' : ''}" data-mode="${k}" aria-pressed="${m === k}">${l}</button>`).join('')}</div>`;
}
function setMode(m, root){
  window.ZBT.setMode(m);
  if (root) { const g = root.querySelector('.tscroll') || root.querySelector('#look .tgwrap'); if (g) g.innerHTML = themeGrid(); root.querySelectorAll('.modesw').forEach(x => x.outerHTML = modeSwitch()); }
  syncModeBtn();
}
function syncModeBtn(){ const b = $('[data-act=mode]'); if (b) { const d = window.ZBT.current().dark; b.textContent = d ? '☀' : '☾'; b.title = d ? 'Light mode' : 'Dark mode'; b.setAttribute('aria-label', b.title); } }
function themeGrid(){
  const cur = window.ZBT.current().id, groups = {};
  window.ZBT.themes.forEach(t => (groups[t.group || 'zeroBloat'] = groups[t.group || 'zeroBloat'] || []).push(t));
  return Object.entries(groups).map(([g, ts]) => `<div class="tgroup"><div class="tgh">${esc(g)}</div><div class="themes">${ts.map(t => themeCard(t, cur)).join('')}</div></div>`).join('');
}
function setTheme(id){
  const t = window.ZBT.apply(id, {cursor: prefs.cursor !== false, picked: true});
  prefs.theme = t.id; savePrefs();
  $$('.theme').forEach(b => b.setAttribute('aria-pressed', b.dataset.theme === t.id));
}
function themePicker(build){
  const old = $('.modal.themes-m'); if (old) old.parentNode.removeChild(old);
  const m = modal(`<div class="row tm-head"><h2 style="margin:0;border:0;padding:0">Themes</h2><span class="spacer"></span><div class="seg tm-tabs" role="tablist"><button class="btn sm" data-tm="pick">Pick one</button><button class="btn sm" data-tm="build">Build your own</button></div><button class="btn sm ghost" data-close>Done</button></div>
    <div data-tmp="pick"><p class="small muted">Themes change the colours, type, logo, buttons and cards straight away. Every theme has a dark and a light version. Your modules and progress stay put.</p>${modeSwitch()}<div class="tscroll">${themeGrid()}</div></div>
    <div data-tmp="build" hidden>${themeBuilder()}</div>
    <div class="tm-extras"><label class="toggle"><input type="checkbox" id="setStars" ${prefs.stars !== false ? 'checked' : ''}><span><b>Shooting stars</b><small>Every so often one zips across the background. Never during practice.</small></span></label>
      <label class="toggle"><input type="checkbox" id="setCursor" ${prefs.cursor !== false ? 'checked' : ''}><span><b>Theme-coloured cursor</b><small>A small dot in the theme's colours instead of the normal arrow.</small></span></label></div>`);
  m.classList.add('wide', 'themes-m');
  const tab = k => { m.querySelectorAll('[data-tmp]').forEach(p => p.hidden = p.dataset.tmp !== k); m.querySelectorAll('[data-tm]').forEach(b => b.classList.toggle('on', b.dataset.tm === k)); };
  tab(build ? 'build' : 'pick');
  bindBuilder(m.querySelector('.tbuild'), () => { m.querySelector('.tscroll').innerHTML = themeGrid(); tab('pick'); });
  m.querySelector('#setStars').onchange = e => { prefs.stars = e.target.checked; savePrefs(); if (prefs.stars && window.zbShootStar) zbShootStar(); };
  m.querySelector('#setCursor').onchange = e => { prefs.cursor = e.target.checked; savePrefs(); window.ZBT.apply(window.ZBT.current().id, {cursor: prefs.cursor}); };
  m.addEventListener('click', e => {
    if ((e.target === m || e.target.closest('[data-close]')) && window.ZBT.current().id === 'preview') { window.ZBT.apply(prefs.theme || window.ZBT.DEFAULT); return; }
    const t = e.target.closest('[data-tm]'); if (t) return tab(t.dataset.tm);
    const d = e.target.closest('[data-deltheme]'); if (d) { e.stopPropagation(); delTheme(d.dataset.deltheme); m.querySelector('.tscroll').innerHTML = themeGrid(); return; }
    const md = e.target.closest('[data-mode]'); if (md) return setMode(md.dataset.mode, m);
    const b = e.target.closest('button.theme[data-theme]'); if (b) setTheme(b.dataset.theme);
  });
}
function delTheme(id){ if (!confirm('Delete this theme?')) return; window.ZBT.removeCustom(id); if (prefs.theme === id) { prefs.theme = window.ZBT.current().id; savePrefs(); } }
document.addEventListener('click', e => { if (e.target.closest('[data-act=desmos]')) openGraph(); if (e.target.closest('[data-act=theme]')) themePicker(); if (e.target.closest('[data-act=mode]')) { window.ZBT.toggleMode(); syncModeBtn(); const tm = $('.modal.themes-m .tscroll'); if (tm) { tm.innerHTML = themeGrid(); $$('.modal.themes-m .modesw').forEach(x => x.outerHTML = modeSwitch()); } } });
setTimeout(syncModeBtn, 0);

/* build your own theme: a few picks, the rest is worked out; live preview while you edit */
function themeBuilder(){
  const cur = window.ZBT.current(), c = cur.c;
  const def = {id: cur.group === 'Yours' ? cur.id : 'my-' + Date.now().toString(36), name: cur.group === 'Yours' ? cur.name : 'My theme', style: cur.style || 'graph', font: cur.fontKey || 'inter',
    tex: cur.texKey || 'grid', r: parseInt(cur.r) || 12, p: {bg: c.bg, card: c.card, text: c.text, acc: c.acc, acc2: c.acc2, ok: c.ok, bad: c.bad}};
  const col = (k, l) => `<label class="tbc"><input type="color" data-col="${k}" value="${def.p[k]}"><span>${l}</span></label>`;
  const opt = (name, list, val, lab) => `<select data-f="${name}">${list.map(x => `<option value="${x}" ${x === val ? 'selected' : ''}>${esc(lab ? lab[x] || x : x)}</option>`).join('')}</select>`;
  return `<div class="tbuild"><div class="tb-l">
      <label class="tbf"><span>Name</span><input data-f="name" value="${esc(def.name)}" maxlength="30"></label>
      <label class="tbf"><span>Style</span>${opt('style', window.ZBT.styles, def.style, STYLE_NAMES)}<small>Changes the logo, buttons, cards and headings.</small></label>
      <label class="tbf"><span>Type</span>${opt('font', window.ZBT.fonts, def.font, {bricolage: 'Bricolage (chunky)', inter: 'Inter (clean)', mono: 'JetBrains Mono (all mono)', mixed: 'Inter + mono headings'})}</label>
      <label class="tbf"><span>Page texture</span>${opt('tex', window.ZBT.textures, def.tex, {grid: 'Graph paper', dots: 'Dots', lines: 'Ruled lines', scan: 'Scanlines', none: 'None'})}</label>
      <label class="tbf"><span>Corners</span><input type="range" data-f="r" min="0" max="24" value="${def.r}"></label>
      <div class="tbcols">${col('bg', 'Background')}${col('card', 'Cards')}${col('text', 'Text')}${col('acc', 'Accent')}${col('acc2', 'Second accent')}${col('ok', 'Right')}${col('bad', 'Wrong')}</div>
      <div class="row" style="margin-top:14px"><button class="btn pri" data-tb="save">Save theme</button><button class="btn" data-tb="copy">Copy as code</button><button class="btn ghost" data-tb="paste">Paste code</button><button class="btn ghost" data-tb="reset">Undo preview</button></div>
      <p class="small muted" data-tbmsg>Everything previews live on this page. Hit Save to keep it.</p></div>
    <div class="tb-r" aria-hidden="true"><div class="tb-prev"><span class="zlogo"><span class="z1">zero</span><span class="z2">Bloat</span><span class="zc"></span></span><h3>Laws of Returns</h3><div class="bar"><i style="width:62%"></i></div><button class="btn pri sm">Continue ▸</button> <button class="btn sm">Practice</button><div class="callout trap" style="margin-top:12px"><div class="lbl">Trap</div><div class="md">MP falls before AP does.</div></div></div></div></div>`;
}
function bindBuilder(root, onSaved){
  const read = () => {
    const g = k => root.querySelector(`[data-f="${k}"]`).value;
    const p = {}; root.querySelectorAll('[data-col]').forEach(i => p[i.dataset.col] = i.value);
    return {id: root._id, name: g('name').trim() || 'My theme', style: g('style'), font: g('font'), tex: g('tex'), r: g('r') + 'px', pill: g('style') === 'brutal' ? '0px' : g('style') === 'rice' ? Math.min(+g('r'), 8) + 'px' : '999px', p};
  };
  const first = root.querySelector('[data-f="name"]'); root._id = window.ZBT.current().group === 'Yours' ? window.ZBT.current().id : 'my-' + Date.now().toString(36);
  const prev = () => window.ZBT.preview(read());
  root.addEventListener('input', prev); root.addEventListener('change', prev);
  const msg = t => root.querySelector('[data-tbmsg]').textContent = t;
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-tb]'); if (!b) return;
    if (b.dataset.tb === 'save') { const t = window.ZBT.saveCustom(read()); prefs.theme = t.id; savePrefs(); if (onSaved) onSaved(t); else route(); toast(`Saved “${t.name}”. It's in the theme picker now.`); }
    if (b.dataset.tb === 'reset') { window.ZBT.apply(prefs.theme || window.ZBT.DEFAULT); msg('Back to your saved theme.'); }
    if (b.dataset.tb === 'copy') { const code = JSON.stringify(read()); (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => msg('Copied. Send it to a friend, they paste it here.'), () => prompt('Copy this:', code)); }
    if (b.dataset.tb === 'paste') { const code = prompt('Paste a theme code:'); if (!code) return; try { const d = JSON.parse(code); if (!d.p || !d.p.bg) throw 0; root._id = 'my-' + Date.now().toString(36); first.value = d.name || 'Pasted theme';
      ['style', 'font', 'tex'].forEach(k => { if (d[k]) root.querySelector(`[data-f="${k}"]`).value = d[k]; }); if (d.r) root.querySelector('[data-f="r"]').value = parseInt(d.r);
      root.querySelectorAll('[data-col]').forEach(i => { if (d.p[i.dataset.col]) i.value = d.p[i.dataset.col]; }); prev(); msg('Loaded. Save it to keep it.'); } catch(err) { msg('That code is not a zeroBloat theme.'); } }
  });
}

function viewSettings(){
  crumbs([['Library','#/'],['Settings & data']]);
  app().innerHTML = `<div class="settings"><h1>Settings</h1>
    <section class="setc"><h2>Look</h2><p class="small muted">Themes, dark or light, your own theme, shooting stars and the cursor all live in the theme menu.</p><button class="btn" data-act="theme">Open themes</button></section>
    <section class="setc" id="desmos"><h2>Graphs and calculator</h2><div id="dzset"><p class="small muted">Checking…</p></div></section>
    <section class="setc"><h2>Backup</h2><div class="row"><button class="btn pri" data-act="export">Export .zerobloat</button><button class="btn" data-act="restore">Restore or merge a .zerobloat</button></div>
      <p class="small muted">A .zerobloat file holds every module plus all your analytics, mug ratings and reading progress. Restoring merges, so nothing you already have is lost.${P.lastExport ? ' Last export: ' + new Date(P.lastExport).toLocaleString() + '.' : ''}</p></section>
    <section class="setc"><h2>Modules</h2>${modules.map(m => `<div class="row card block"><b>${esc(modTitle(m))}</b><span class="small muted">${esc(m.id)}, v${esc(m.version||'?')}${m._bundled?', built in':m._cls?', from your class':''}</span>${etaTag(lessonTimes(m, m.chapters))}<span class="spacer"></span><button class="btn sm" data-dl="${esc(m.id)}">Download module</button>${m._cls ? '' : `<button class="btn sm bad" data-rm="${esc(m.id)}">Remove</button>`}</div>`).join('') || '<div class="muted">None yet. <a href="#/make">Make one</a>.</div>'}</section>
    <section class="setc danger"><h2>Danger zone</h2><p class="small muted">Deletes every answer, rating and reading mark ${Cloud.uid() ? 'in your account and on every device signed in to it' : 'on this device'}. Modules stay.</p><button class="btn bad" data-act="wipe">Delete all progress</button></section></div>`;
  if (location.hash.endsWith('/theme')) setTimeout(() => themePicker(true), 50);
  if (location.hash.endsWith('/desmos')) setTimeout(() => $('#desmos').scrollIntoView({block: 'start'}), 50);
  desmosSettings($('#dzset'));
  app().onclick = async e => {
    const dl = e.target.closest('[data-dl]'); if (dl) { const m = realMod(dl.dataset.dl); download(m.id + '.zbmod.json', JSON.stringify(bareModule(m), null, 1)); }
    const rm = e.target.closest('[data-rm]'); if (rm && confirm(Cloud.removeText(realMod(rm.dataset.rm)))) { Cloud.forget(realMod(rm.dataset.rm)); const i = modules.findIndex(m => m.id === rm.dataset.rm); const m = modules[i]; modules.splice(i,1); await saveModules(); modulesChanged(); if (m._bundled) { if (Cloud.uid()) setHidden([...hiddenMods(), m.id]); else { const hidden = (await DB.get(AK('hiddenBundled'))) || []; hidden.push(m.id); await DB.set(AK('hiddenBundled'), hidden); } } route(); }
    if (e.target.closest('[data-act=wipe]') && confirm('Delete ALL progress and analytics? Export a backup first if you might want it back.')) { if (!await Cloud.wipe()) return; P = Object.assign(blankProgress(), {set: P.set, _sync: P._sync}); saveProgress(); toast('Progress deleted. Fresh start.'); route(); }
  };
}

/* Settings > Desmos: each person's own free key fetches an offline copy; the key itself is never saved */
async function desmosSettings(box){
  if (!box) return;
  const st = await Dz.status();
  if (st !== 'none') {
    box.innerHTML = `<p><b>Desmos is ready${st === 'built in' ? ' (built into this file)' : st === 'account' ? ' for your account' : ' on this device'}.</b> The Graph, 3D graph and Calculator tabs in the <kbd>/</kbd> panel work offline, and Desmos graphs in lessons draw live.</p>
      <div class="row"><button class="btn" data-dzs="open">Open the graph</button>${st === 'saved' ? '<button class="btn bad" data-dzs="rm">Remove the offline copy</button>' : ''}</div>`;
  } else if (ONWEB) {
    box.innerHTML = `<p><b>The graphing calculator is ready.</b> It's in the <kbd>/</kbd> panel: Graph, 3D graph and Calculator.</p><div class="row"><button class="btn" data-dzs="open">Open the graph</button></div>${Cloud.uid() && Dz.why() === 'empty' ? '<p>Desmos is on for you, but the calculator hasn\'t been put in yet.</p>' + (Cloud.may().admin ? '<p><a class="btn sm" href="#/admin/storage">Put it in from Admin › Storage</a></p>' : '') : ''}<p class="small muted">Want Desmos instead? An admin can switch it on for your account. Have your own copy of Desmos's <code>calculator.js</code>? <button class="btn sm ghost" data-dzs="file">Load the file</button></p><p class="small" id="dzmsg" role="status"></p>`;
  } else {
    box.innerHTML = `<p><b>The graphing calculator works whenever you have internet.</b> To use it with no internet, or if you'd rather have Desmos, add your own free Desmos key once. The app saves an offline copy in this browser. The key is used for that one download and is not kept.</p>
      <ol class="small"><li>Get a free key at <b>desmos.com/my-api</b>.</li><li>Paste it here and press <b>Get offline copy</b>.</li></ol>
      <div class="row"><input id="dzkey" class="inp" placeholder="Your Desmos API key" autocomplete="off" spellcheck="false" style="flex:1;min-width:220px"><button class="btn pri" data-dzs="get">Get offline copy</button></div>
      <p class="small muted">Already have Desmos's <code>calculator.js</code>? <button class="btn sm ghost" data-dzs="file">Load the file instead</button></p><p class="small" id="dzmsg" role="status"></p>`;
  }
  const say = (t, bad) => { const m = $('#dzmsg', box); if (m) { m.textContent = t; m.style.color = bad ? 'var(--bad)' : ''; } };
  box.onclick = async e => {
    const b = e.target.closest('[data-dzs]'); if (!b) return;
    const k = b.dataset.dzs;
    if (k === 'open') return Dz.show(null);
    if (k === 'rm') { if (!confirm('Remove the offline Desmos copy from this browser?')) return; await Dz.remove(); toast('Desmos copy removed. Reload the page to unload it.'); return desmosSettings(box); }
    if (k === 'get') { const inp = $('#dzkey', box); b.disabled = true; say('Downloading Desmos…');
      try { const n = await Dz.fetchCopy(inp.value); inp.value = ''; toast(`Desmos saved (${Math.round(n / 1024)} KB). Works offline now.`); desmosSettings(box); }
      catch(err) { say(err.message, true); b.disabled = false; } }
    if (k === 'file') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.js,text/javascript';
      i.onchange = async () => { try { await Dz.fromFile(i.files[0]); toast('Desmos saved. Works offline now.'); desmosSettings(box); } catch(err) { say(err.message, true); } }; i.click(); }
  };
}

/* shooting stars: small ASCII meteors falling at random angles, now and then a little cluster.
   One shower every 7-18 s, behind everything, never during practice. Off with reduced motion or in the theme menu. */
(function(){
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let sky = null, timer = null;
  const ensure = () => { if (!sky) { sky = document.createElement('div'); sky.id = 'sky'; sky.setAttribute('aria-hidden', 'true'); document.body.prepend(sky); } return sky; };
  const TRAILS = ['.  ·  ∙ ⋅ · ∘ •', '.   .  ·  · ∙ ∙ •', '·  ⋅ · ∙ ∘', '.  ·  :  ⁘ ⁙'], HEADS = ['✦', '✧', '*', '⋆', '✶'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  function meteor(x, y, ang, delay, size){
    const s = document.createElement('span'), rad = ang * Math.PI / 180, dist = rnd(280, 620);
    const trail = TRAILS[Math.floor(Math.random() * TRAILS.length)], head = HEADS[Math.floor(Math.random() * HEADS.length)];
    s.className = 'star';
    s.innerHTML = `<b>${trail}</b><i>${head}</i>`;
    s.style.cssText = `left:${x}px;top:${y}px;font-size:${size}px;--rot:${ang}deg;--dx:${Math.cos(rad) * dist}px;--dy:${Math.sin(rad) * dist}px;--dur:${rnd(1.6, 2.8).toFixed(2)}s;animation-delay:${delay}s`;
    ensure().appendChild(s);
    s.addEventListener('animationend', () => s.parentNode && s.parentNode.removeChild(s));
  }
  function shower(){
    const W = innerWidth, H = innerHeight;
    const ang = rnd(28, 152);                         // always heading downwards, left or right
    const x = rnd(W * .05, W * .95), y = rnd(-20, H * .35);
    if (Math.random() < .35) {                        // a cluster: same direction, a few small ones close together
      const n = 3 + Math.floor(Math.random() * 4);
      for (let k = 0; k < n; k++) meteor(x + rnd(-120, 120), y + rnd(-60, 60), ang + rnd(-4, 4), k * rnd(.08, .3), rnd(9, 13));
    } else {
      const n = 1 + Math.floor(Math.random() * 2);
      for (let k = 0; k < n; k++) meteor(k ? rnd(W * .05, W * .95) : x, k ? rnd(-20, H * .35) : y, k ? rnd(28, 152) : ang, k * rnd(.4, 1.2), rnd(10, 14));
    }
  }
  function tick(){
    if (!document.hidden && prefs.stars !== false && !document.body.classList.contains('locked')) shower();
    timer = setTimeout(tick, rnd(7000, 18000));
  }
  timer = setTimeout(tick, rnd(2000, 4500));
  window.zbShootStar = () => { clearTimeout(timer); shower(); timer = setTimeout(tick, rnd(7000, 18000)); };
})();

/* scroll helpers: fades on long lists, a "more below" nudge, and the page progress line */
function fscrollUpdate(el){
  const up = el.scrollTop > 4, down = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
  el.classList.toggle('more-up', up); el.classList.toggle('more-down', down);
  const h = el.nextElementSibling; if (h && h.classList.contains('fsc-hint')) h.classList.toggle('gone', !down || up);
}
function bindFscroll(root){
  (root || document).querySelectorAll('.fscroll').forEach(el => {
    if (el._fs) return fscrollUpdate(el); el._fs = true;
    el.addEventListener('scroll', () => fscrollUpdate(el), {passive: true});
    if (el.scrollHeight > el.clientHeight + 4 && !(el.nextElementSibling && el.nextElementSibling.classList.contains('fsc-hint'))) {
      const n = $$(':scope > :not(.un)', el).length, h = document.createElement('div'); h.className = 'fsc-hint'; h.innerHTML = `<i></i>Scroll for all ${n}`; el.after(h);
      h.onclick = () => el.scrollBy({top: el.clientHeight * .8, behavior: 'smooth'});
    }
    fscrollUpdate(el);
  });
}
(function(){
  const bar = document.createElement('div'); bar.id = 'scrollbar'; bar.setAttribute('aria-hidden', 'true'); document.body.appendChild(bar);
  let raf = 0;
  const upd = () => { raf = 0; const max = document.documentElement.scrollHeight - innerHeight; bar.style.setProperty('--sp', max > 40 ? Math.min(1, scrollY / max) : 0); };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(upd); }, {passive: true});
  addEventListener('resize', upd);
  new MutationObserver(() => { requestAnimationFrame(() => { bindFscroll(); upd(); }); }).observe(document.getElementById('app'), {childList: true});
})();
