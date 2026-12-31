// zeroBloat website: keeps a copy of the app, so it opens with no internet exactly like the offline file does.
const VER = '__VER__', APP = 'zb-app-' + VER, DICT = 'zb-dict-1', CALC = 'zb-calc-__CALC__';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(['./', 'app.webmanifest', 'icon.svg'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('zb-') && k !== APP && k !== DICT && k !== CALC).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // accounts and Wikipedia are never cached here
  if (/\/calc\//.test(u.pathname)) {   // the graphing calculator: kept from its first use, so graphs work offline after that
    e.respondWith(caches.open(CALC).then(c => c.match(e.request, {ignoreSearch: true}).then(hit => hit || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (e.request.mode === 'navigate') {
    // newest version when the internet is quick enough, the saved one otherwise
    const live = fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(APP).then(k => k.put('./', c)); } return r; });
    const slow = new Promise(r => setTimeout(r, 4000)).then(() => caches.match('./')).then(r => r || live);
    e.respondWith(Promise.race([live, slow]).then(r => r.ok ? r : caches.match('./').then(c => c || r)).catch(() => caches.match('./')));
    return;
  }
  const dict = u.pathname.endsWith('/dict.zbdict');
  e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(hit => hit || fetch(e.request).then(r => { if (r.ok && dict) { const c = r.clone(); caches.open(DICT).then(k => k.put(e.request, c)); } return r; })));
});
