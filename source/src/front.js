/* ---------- the website's front page and sign-in ----------
   Someone who isn't signed in sees only these two. No module, and no list of modules, is loaded for them. */
function viewFront(){
  crumbs([]);
  app().innerHTML = `<div class="front">
    <section class="fr-top"><div class="fr-say">${LOGO}
      <p class="fr-line">Study things you can grab.</p>
      <p class="fr-p">Lessons you drag, bend and break until they make sense. Then practice that finds what you keep getting wrong and brings it back.</p>
      ${online() ? '<div class="row fr-go"><a class="btn pri big" href="#/account/new">Make an account</a><a class="btn big" href="#/account">Sign in</a></div><p class="small muted">Free. A username and a password, no email.</p>' : '<p class="fr-off"><b>You\'re offline.</b> Signing in needs the internet once. After that zeroBloat opens without it.</p>'}</div>
      <figure class="fr-demo"><figcaption><span class="kick">Try one</span><b id="frask">Drag the dot. Put the bottom of the curve at (2, −3).</b></figcaption>
        <svg id="frsvg" viewBox="0 0 400 320" role="group" aria-label="Graph of a parabola with a point you can move"><g class="fr-grid"></g><path class="fr-axis" d="M0 160H400M200 0V320"/><path id="frcurve"/><circle id="frhalo" r="20"/><circle id="frdot" r="9" tabindex="0" role="slider" aria-label="Lowest point of the curve. Use the arrow keys."/></svg>
        <p class="mono" id="freq" aria-live="polite"></p></figure></section>
    <section class="fr-what"><h2>What's in it</h2><dl>
      <div><dt>Lessons in small screens</dt><dd>One idea at a time, with a question before the answer so you have to think first.</dd></div>
      <div><dt>Practice that remembers</dt><dd>Every wrong answer and every slow one is kept, so you see where the marks are going.</dd></div>
      <div><dt>Things that move</dt><dd>3D scenes you can turn, graphs with sliders, and Python and Java you can edit and run.</dd></div>
      <div><dt>Everything one key away</dt><dd>Press <kbd>/</kbd> for a dictionary, Wikipedia, sums and graphs without leaving the page.</dd></div>
      <div><dt>Any subject you like</dt><dd>Make a module for your own class with an AI, or add one from the marketplace. Each one there is checked first.</dd></div>
      <div><dt>Classes</dt><dd>Join with a code. Homework, tests and exams from your teacher turn up next to your own work.</dd></div>
      <div><dt>On every device</dt><dd>Your progress, modules and theme follow your account, and it keeps working when the internet doesn't.</dd></div></dl></section>
    <section class="fr-look"><h2>Make it yours</h2><p class="muted">Pick a look. It comes with you when you sign up.</p><div class="fr-themes">${['bubblegum', 'chalk', 'mocha', 'gruvbox', 'synthwave', 'notebook'].map(id => window.ZBT.themes.find(t => t.id === id)).filter(Boolean).map(t => `<button class="fr-th" data-frt="${esc(t.id)}" aria-pressed="${t.id === window.ZBT.current().id}" style="--b:${t.c.bg};--t:${t.c.text};--a:${t.c.acc};--l:${t.c.line2}"><i></i>${esc(t.name)}</button>`).join('')}</div></section>
    <section class="fr-end"><h2>Ready?</h2><div class="row"><a class="btn pri big" href="#/account/new" data-online>Make an account</a><a class="btn big" href="#/account" data-online>Sign in</a></div><p class="small muted">Under 18? Check with a parent first. ${LOGNOTE}</p><p class="small dim">zeroBloat ${APP_VERSION}</p></section></div>`;
  frontDemo();
  app().onclick = e => { const b = e.target.closest('[data-frt]'); if (!b) return; setTheme(b.dataset.frt); $$('.fr-th').forEach(x => x.setAttribute('aria-pressed', x === b)); };
}
function frontDemo(){
  const svg = $('#frsvg'), dot = $('#frdot'), S = 40; let h = -2, k = 1, won = false;
  $('.fr-grid', svg).innerHTML = Array.from({length: 9}, (_, i) => `<path d="M${(i + 1) * S} 0V320"/>`).join('') + Array.from({length: 7}, (_, i) => `<path d="M0 ${(i + 1) * S}H400"/>`).join('');
  const n = v => String(v).replace('-', '−'), part = (v, f) => v === 0 ? '' : ` ${v > 0 === f ? '+' : '−'} ${Math.abs(v)}`;
  const draw = () => {
    let d = ''; for (let x = -5; x <= 5.001; x += .1) { const y = (x - h) ** 2 + k; d += (d ? 'L' : 'M') + (200 + x * S).toFixed(1) + ' ' + Math.max(-60, 160 - y * S).toFixed(1); }
    $('#frcurve').setAttribute('d', d); [dot, $('#frhalo')].forEach(c => { c.setAttribute('cx', 200 + h * S); c.setAttribute('cy', 160 - k * S); });
    dot.setAttribute('aria-valuetext', `${h}, ${k}`); $('#freq').textContent = `y = ${h ? `(x${part(h, false)})²` : 'x²'}${part(k, true)}`;
    if (h === 2 && k === -3 && !won) { won = true; svg.classList.add('won'); $('#frask').textContent = 'That\'s it. The bracket moves it sideways, the number at the end moves it up and down.'; }
  };
  const set = (x, y) => { h = Math.max(-4, Math.min(4, x)); k = Math.max(-3, Math.min(3, y)); draw(); };
  const at = e => { const b = svg.getBoundingClientRect(); set(Math.round(((e.clientX - b.left) / b.width * 400 - 200) / S), Math.round((160 - (e.clientY - b.top) / b.height * 320) / S)); };
  [dot, $('#frhalo')].forEach(c => { c.onpointerdown = e => { e.preventDefault(); dot.focus({preventScroll: true}); c.setPointerCapture(e.pointerId); c.onpointermove = at; }; c.onpointerup = c.onpointercancel = () => { c.onpointermove = null; }; });
  dot.onkeydown = e => { const m = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[e.key]; if (m) { e.preventDefault(); set(h + m[0], k + m[1]); } };
  draw();
}
function viewSignIn(tab, name){
  tab = ['new', 'forgot'].includes(tab) ? tab : 'in';
  crumbs(needsLogin() ? [] : [['Library', '#/'], ['Account']]);
  const pass = (label, ac) => `<label>${label}<span class="acpass"><input class="inp" type="password" name="p" autocomplete="${ac}" minlength="8" maxlength="72" required><button class="btn sm ghost" type="button" data-eye aria-label="Show the password">Show</button></span></label>`;
  const T = {in: ['Sign in', 'Sign in', pass('Password', 'current-password')], new: ['Make an account', 'Make my account', pass('Password, 8 characters or more', 'new-password')],
    forgot: ['Forgot your password?', 'Set the new password', `<label>Recovery code<input class="inp mono" name="c" autocomplete="off" required></label>` + pass('New password', 'new-password')]}[tab];
  app().innerHTML = `<div class="auth"><div class="auth-card">
    ${tab === 'forgot' ? '' : `<nav class="auth-tabs" aria-label="Sign in or make an account"><a href="#/account" ${tab === 'in' ? 'aria-current="page"' : ''}>Sign in</a><a href="#/account/new" ${tab === 'new' ? 'aria-current="page"' : ''}>Make an account</a></nav>`}
    <h1>${tab === 'in' ? 'Welcome back' : tab === 'new' ? 'Pick a name, start studying' : T[0]}</h1>
    <p class="muted">${tab === 'new' ? 'A username and a password. No email.' : tab === 'in' ? 'Your progress, modules and theme are where you left them.' : 'Use the recovery code you saved when you signed up. Lost that too? The person who runs this site can make you a one-day code.'}</p>
    ${online() ? `${tab !== 'forgot' && Cloud.google() && ONWEB ? '<button class="btn wide" data-goog>Continue with Google</button><p class="small muted acor">or</p>' : ''}
    <form class="acf"><label>Username<input class="inp" name="u" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" title="3 to 20 letters, numbers or underscores" value="${esc(name || '')}" required></label>${T[2]}
      <p class="acerr" role="alert"></p><button class="btn pri wide big">${T[1]}</button></form>
    ${tab === 'new' ? `<p class="small muted">Your username is shown on modules you share and to a teacher whose class you join, so don't use your full name. Under 18? Check with a parent first. ${LOGNOTE}</p>` : `<p class="small">${tab === 'in' ? '<a href="#/account/forgot">Forgot your password?</a>' : '<a href="#/account">Back to sign in</a>'}</p>`}` : `<p><b>You're offline.</b> Signing in needs the internet.${needsLogin() ? '' : ' Everything on this device still works.'}</p>`}</div></div>`;
  const f = $('form', app()); if (!f) return;
  const g = $('[data-goog]', app()); if (g) g.onclick = () => Cloud.googleGo();
  $('[data-eye]', f).onclick = e => { const i = f.p, on = i.type === 'password'; i.type = on ? 'text' : 'password'; e.target.textContent = on ? 'Hide' : 'Show'; e.target.setAttribute('aria-label', on ? 'Hide the password' : 'Show the password'); i.focus(); };
  if (innerWidth > 700) (name ? f.p : f.u).focus();
  f.onsubmit = async e => {
    e.preventDefault(); const b = $('.btn.pri', f), msg = $('.acerr', f), u = f.u.value.trim().toLowerCase(), p = f.p.value; msg.textContent = ''; b.disabled = true;
    try {
      let code = '';
      if (tab === 'new') code = (await Cloud.signup(u, p)).code;
      if (tab === 'forgot') code = (await Cloud.account({do: 'recover', username: u, code: f.c.value, password: p})).code;
      const enter = async () => { await Cloud.password(u, p); history.replaceState(null, '', '#/account'); lastHash = location.hash; };
      if (code) { let e2 = null; try { await enter(); } catch(x) { e2 = x; } route(); showCode(code, () => e2 ? toast(e2.message, 5000) : signedIn()); }   // the code is shown even if signing in fails
      else { await enter(); await signedIn(); }
    } catch(x) { msg.textContent = x.code === 'invalid_credentials' ? "That username and password don't match." : x.message; b.disabled = false; }
  };
}
