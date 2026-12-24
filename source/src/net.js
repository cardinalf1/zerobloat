/* ---------- online check, shared by Wikipedia, accounts and the marketplace ----------
   window.Net = {online, check(), on(fn)}. `online` starts from navigator.onLine and follows the online/offline
   events; check() makes a real request and updates it. It only says the internet is reachable: every feature
   that fetches should still fall back on its own failure. */
const Net = (() => {
  const subs = new Set();
  const N = {online: navigator.onLine !== false};
  const set = v => { v = !!v; if (v === N.online) return; N.online = v; subs.forEach(f => { try { f(v); } catch(e) { console.error(e); } }); };
  N.on = fn => { subs.add(fn); return () => subs.delete(fn); };
  let pending = null;
  N.check = () => pending || (pending = (async () => {
    if (navigator.onLine === false) { set(false); return false; }
    try {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 5000);
      await fetch('https://simple.wikipedia.org/api/rest_v1/', {method: 'HEAD', mode: 'no-cors', cache: 'no-store', signal: c.signal});
      clearTimeout(t); set(true); return true;
    } catch(e) { set(false); return false; }
    finally { setTimeout(() => pending = null, 0); }
  })());
  addEventListener('online', () => N.check());
  addEventListener('offline', () => set(false));
  return N;
})();
window.Net = Net;
