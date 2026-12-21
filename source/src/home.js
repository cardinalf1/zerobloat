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
  return `<div class="spine" aria-hidden="true">${m.chapters.map((c, i) => `<i style="--cc:${chapColor(i)};--f:${pct(chapterMastery(m, c).overall, 1)}%"></i>`).join('')}</div>`;
}
function viewHome(){
  crumbs([['Library']]);
  const subs = subjects().slice().sort((a,b) => String(a.class).localeCompare(String(b.class), undefined, {numeric: true}) || a.subject.localeCompare(b.subject));
  let h = `<section class="hello${subs.length ? '' : ' solo'}"><div class="hello-l">${LOGO}
    <p class="tag">Learn it, skip the fluff. Drag the curves, mug up the exact words, and practise until you stop second-guessing. It all stays on this device, with no account.</p>
    <div class="acts"><a class="btn pri" href="#/make">✎ Make a module</a><button class="btn" data-act="import">＋ Add a module file</button><button class="btn ghost" data-act="restore">↥ Restore backup</button><button class="btn ghost" data-act="export">↧ Export backup</button></div></div>
    ${subs.length ? todayCard(subs) : ''}</section>`;
  if (!subs.length) h += `<section class="starter"><h2>Get your first subject in</h2><div class="starts">
      <a class="start" href="#/make"><b>Build one with AI</b><span>Answer a few questions about your class and subject. You get one prompt to paste into Claude, ChatGPT or Gemini.</span></a>
      <button class="start" data-act="import"><b>I have a module file</b><span>A <code>.zbmod.json</code> from a friend or a teacher.</span></button>
      <button class="start" data-act="restore"><b>Restore a backup</b><span>A <code>.zerobloat</code> file with your modules and progress.</span></button></div></section>`;
  const byClass = {};
  subs.forEach(m => { const k = [m.board, m.class ? 'Class ' + String(m.class).replace(/^class\s*/i,'') : ''].filter(Boolean).join(' · ') || 'Other'; (byClass[k] = byClass[k] || []).push(m); });
  Object.entries(byClass).forEach(([k, list]) => {
    h += `<div class="shelf"><h2 class="shelf-h">${esc(k)}</h2><div class="subjects">` + list.map(m => {
      const ov = subjMastery(m), nx = nextLesson(m), qn = m.chapters.reduce((s,c) => s + c.questions.length, 0);
      return `<article class="subj">${spine(m)}<div class="subj-b"><a class="subj-main" href="#/m/${esc(m.id)}"><h3>${esc(m.subject)}</h3>
        <div class="small muted">${m.chapters.length} chapter${m.chapters.length === 1 ? '' : 's'}, ${qn} questions${m._mods.length > 1 ? `, ${m._mods.length} packs` : ''}</div></a>
        <div class="subj-pct"><div class="bar"><i style="width:${pct(ov,1)}%"></i></div><span class="mono small">${pct(ov,1)}%</span></div>
        <ol class="subj-ch">${m.chapters.map((c, i) => { const cm = chapterMastery(m, c).overall; return `<li style="--cc:${chapColor(i)}"><a href="#/m/${esc(m.id)}/c/${esc(c.id)}"><span class="cdot"></span>${esc(c.title)}<span class="spacer"></span><span class="mono small dim">${pct(cm,1)}%</span></a></li>`; }).join('')}</ol>
        ${nx ? `<a class="btn sm pri" href="#/m/${esc(m.id)}/c/${esc(nx.c.id)}/${esc(nx.s.id)}">Continue: ${esc(nx.s.title)} ▸</a>` : `<a class="btn sm" href="#/m/${esc(m.id)}/practice">Everything read. Go practise ▸</a>`}</div></article>`;
    }).join('') + '</div></div>';
  });
  h += `<div class="drop" id="drop">Drop a module, backup, dictionary or .zim file here, or click to pick one</div>
    <p class="small dim foot">zeroBloat ${APP_VERSION}. ${DB.persistent() ? 'Saved in this browser. Export a backup now and then, because clearing browser data wipes it.' : 'Storage is blocked here, so progress is lost when you close this tab. Export a backup before closing.'}</p>`;
  app().innerHTML = h;
  bindDrop($('#drop'));
}

/* ---------- themes ---------- */
function themeGrid(){
  const cur = window.ZBT.current().id;
  return `<div class="themes">${window.ZBT.themes.map(t => { const c = t.c; return `<button class="theme" data-theme="${t.id}" aria-pressed="${t.id === cur}" style="--tb:${c.bg};--tc:${c.card};--tl:${c.line};--tt:${c.text};--tm:${c.muted};--ta:${c.acc};--to:${c['on-acc']};--tr:${t.r};--tf:${t.font.replace(/"/g, "'")}">
    <span class="tp"><span class="tp-card"><b>Aa</b><i style="background:${c.c1}"></i><i style="background:${c.c2}"></i><i style="background:${c.c3}"></i><i style="background:${c.c4}"></i></span><span class="tp-btn">Start</span></span>
    <span class="tn"><b>${esc(t.name)}</b><small>${esc(t.blurb)}</small></span></button>`; }).join('')}</div>`;
}
function setTheme(id){
  const t = window.ZBT.apply(id, {cursor: prefs.cursor !== false});
  prefs.theme = t.id; savePrefs();
  $$('.theme').forEach(b => b.setAttribute('aria-pressed', b.dataset.theme === t.id));
}
function themePicker(){
  const m = modal(`<div class="row"><h2 style="margin:0;border:0;padding:0">Pick a theme</h2><span class="spacer"></span><button class="btn sm ghost" data-close>Done</button></div><p class="small muted">It changes the whole app straight away. Your modules and progress don't change.</p>${themeGrid()}`);
  m.classList.add('wide');
  m.addEventListener('click', e => { const b = e.target.closest('[data-theme]'); if (b) setTheme(b.dataset.theme); });
}
document.addEventListener('click', e => { if (e.target.closest('[data-act=theme]')) themePicker(); });

function viewSettings(){
  crumbs([['Library','#/'],['Settings & data']]);
  app().innerHTML = `<div class="settings"><h1>Settings</h1>
    <section class="setc"><h2>Look</h2>${themeGrid()}
      <label class="toggle"><input type="checkbox" id="setCursor" ${prefs.cursor !== false ? 'checked' : ''}><span><b>Theme-coloured cursor</b><small>A small dot in the theme's colours instead of the normal arrow.</small></span></label></section>
    <section class="setc"><h2>Backup</h2><div class="row"><button class="btn pri" data-act="export">Export .zerobloat</button><button class="btn" data-act="restore">Restore or merge a .zerobloat</button></div>
      <p class="small muted">A .zerobloat file holds every module plus all your analytics, mug ratings and reading progress. Restoring merges, so nothing you already have is lost.${P.lastExport ? ' Last export: ' + new Date(P.lastExport).toLocaleString() + '.' : ''}</p></section>
    <section class="setc"><h2>Modules</h2>${modules.map(m => `<div class="row card block"><b>${esc(modTitle(m))}</b><span class="small muted">${esc(m.id)}, v${esc(m.version||'?')}${m._bundled?', built in':''}</span><span class="spacer"></span><button class="btn sm" data-dl="${esc(m.id)}">Download module</button><button class="btn sm bad" data-rm="${esc(m.id)}">Remove</button></div>`).join('') || '<div class="muted">None yet. <a href="#/make">Make one</a>.</div>'}</section>
    <section class="setc danger"><h2>Danger zone</h2><p class="small muted">Deletes every answer, rating and reading mark on this device. Modules stay.</p><button class="btn bad" data-act="wipe">Delete all progress</button></section></div>`;
  $('#setCursor').onchange = e => { prefs.cursor = e.target.checked; savePrefs(); window.ZBT.apply(window.ZBT.current().id, {cursor: prefs.cursor}); };
  app().onclick = async e => {
    const th = e.target.closest('[data-theme]'); if (th) return setTheme(th.dataset.theme);
    const dl = e.target.closest('[data-dl]'); if (dl) { const m = realMod(dl.dataset.dl), c = {...m}; delete c._bundled; download(m.id + '.zbmod.json', JSON.stringify(c, null, 1)); }
    const rm = e.target.closest('[data-rm]'); if (rm && confirm('Remove this module? Your stats for it stay safe in the backup.')) { const i = modules.findIndex(m => m.id === rm.dataset.rm); const m = modules[i]; modules.splice(i,1); await saveModules(); modulesChanged(); if (m._bundled) { const hidden = (await DB.get('hiddenBundled')) || []; hidden.push(m.id); await DB.set('hiddenBundled', hidden); } route(); }
    if (e.target.closest('[data-act=wipe]') && confirm('Delete ALL progress and analytics? Export a backup first if you might want it back.')) { P = blankProgress(); saveProgress(); toast('Progress deleted. Fresh start.'); route(); }
  };
}
