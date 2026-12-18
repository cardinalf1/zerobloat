/* Minimal ZIM (Kiwix) reader: reads entries straight from a File/Blob with slice(), zstd clusters via fzstd.
   Spec: https://wiki.openzim.org/wiki/ZIM_file_format */
class ZimReader {
  constructor(file){ this.f = file; this.cache = new Map(); }
  async bytes(pos, len){ return new Uint8Array(await this.f.slice(pos, pos + len).arrayBuffer()); }
  async open(){
    const h = new DataView((await this.bytes(0, 80)).buffer);
    if (h.getUint32(0, true) !== 72173914) throw new Error('Not a ZIM file.');
    const u64 = o => Number(h.getBigUint64(o, true));
    this.major = h.getUint16(4, true); this.minor = h.getUint16(6, true);
    this.entryCount = h.getUint32(24, true); this.clusterCount = h.getUint32(28, true);
    this.urlPtrPos = u64(32); this.titlePtrPos = u64(40); this.clusterPtrPos = u64(48); this.mimeListPos = u64(56);
    this.mainPage = h.getUint32(64, true);
    // mime list
    const mb = await this.bytes(this.mimeListPos, Math.min(4096, this.urlPtrPos - this.mimeListPos));
    this.mimes = []; let s = 0;
    for (let i = 0; i < mb.length; i++) if (mb[i] === 0) { if (i === s) break; this.mimes.push(new TextDecoder().decode(mb.subarray(s, i))); s = i + 1; }
    this.td = new TextDecoder();
    // which namespace holds articles? new ZIMs: C, old: A
    const e0 = await this.entryByUrlIndex(Math.floor(this.entryCount / 2));
    this.contentNs = (this.minor >= 1 || e0.ns === 'C') ? 'C' : 'A';
    // title order: new ZIMs store it as an entry (front articles first choice), old ones via the header list
    this.titles = null; this.titleCount = this.entryCount;
    for (const k of ['listing/titleOrdered/v1', 'listing/titleOrdered/v0']) {
      try { const e = await this.find('X', k); if (e) { const d = await this.data(e); this.titles = new Uint32Array(d.slice().buffer); this.titleCount = this.titles.length; break; } } catch(_){}
    }
    this.meta = {};
    for (const k of ['Title', 'Description', 'Language', 'Date']) { try { const e = await this.find('M', k); if (e) this.meta[k] = this.td.decode(await this.data(e)); } catch(_){} }
    return this;
  }
  async urlPtr(i){ const b = await this.bytes(this.urlPtrPos + 8*i, 8); return Number(new DataView(b.buffer).getBigUint64(0, true)); }
  async titleIdx(i){ const b = await this.bytes(this.titlePtrPos + 4*i, 4); return new DataView(b.buffer).getUint32(0, true); }
  async entryAt(pos){
    const b = await this.bytes(pos, 1024); const d = new DataView(b.buffer);
    const mime = d.getUint16(0, true), ns = String.fromCharCode(b[3]);
    const e = {mime, ns, redirect: mime === 0xffff};
    let o;
    if (e.redirect) { e.target = d.getUint32(8, true); o = 12; } else { e.cluster = d.getUint32(8, true); e.blob = d.getUint32(12, true); o = 16; }
    let z = b.indexOf(0, o); e.url = this.td.decode(b.subarray(o, z)); o = z + 1;
    z = b.indexOf(0, o); e.title = this.td.decode(b.subarray(o, z)) || e.url;
    e.mimeType = e.redirect ? '' : this.mimes[mime];
    return e;
  }
  async entryByUrlIndex(i){ const e = await this.entryAt(await this.urlPtr(i)); e.index = i; return e; }
  async resolve(e, depth=0){ while (e && e.redirect && depth++ < 10) e = await this.entryByUrlIndex(e.target); return e; }
  // binary search by namespace+url
  async find(ns, url){
    let lo = 0, hi = this.entryCount - 1; const key = ns + '/' + url;
    while (lo <= hi) { const mid = (lo + hi) >> 1; const e = await this.entryByUrlIndex(mid); const k = e.ns + '/' + e.url;
      if (k === key) return e; if (k < key) lo = mid + 1; else hi = mid - 1; }
    return null;
  }
  async titleEntry(i){ return this.entryByUrlIndex(this.titles ? this.titles[i] : await this.titleIdx(i)); }
  // prefix search on titles (title list is sorted by namespace+title)
  async searchTitles(q, n=12){
    q = q.trim(); if (!q) return [];
    const variants = [...new Set([q, q[0].toUpperCase() + q.slice(1), q.toLowerCase(), q.replace(/\b\w/g, c => c.toUpperCase())])];
    const out = [], seen = new Set(), ns = this.contentNs;
    for (const v of variants) {
      const key = ns + '/' + v;
      let lo = 0, hi = this.titleCount;
      while (lo < hi) { const mid = (lo + hi) >> 1; const e = await this.titleEntry(mid); if ((e.ns + '/' + e.title) < key) lo = mid + 1; else hi = mid; }
      for (let i = lo; i < this.titleCount && out.length < n; i++) {
        const e = await this.titleEntry(i);
        if (e.ns !== ns || !e.title.startsWith(v)) break;
        if (!e.redirect && !/html/.test(e.mimeType)) continue;
        if (!seen.has(e.title)) { seen.add(e.title); out.push(e); }
      }
      if (out.length >= n) break;
    }
    return out;
  }
  async cluster(n){
    if (this.cache.has(n)) return this.cache.get(n);
    const pb = await this.bytes(this.clusterPtrPos + 8*n, 16); const pd = new DataView(pb.buffer);
    const start = Number(pd.getBigUint64(0, true));
    const end = n + 1 < this.clusterCount ? Number(pd.getBigUint64(8, true)) : this.urlPtrPos > start ? Math.min(this.f.size, start + 64e6) : this.f.size;
    const raw = await this.bytes(start, (n + 1 < this.clusterCount ? end : this.f.size) - start);
    const info = raw[0], comp = info & 15, ext = !!(info & 16);
    let body;
    if (comp === 0 || comp === 1) body = raw.subarray(1);
    else if (comp === 5) body = fzstd.decompress(raw.subarray(1));
    else throw new Error(comp === 4 ? 'This ZIM uses old xz compression. Grab a newer ZIM from kiwix.org (2021+ files use zstd).' : 'Unknown ZIM compression ' + comp);
    const c = {body, ext}; this.cache.set(n, c);
    if (this.cache.size > 4) this.cache.delete(this.cache.keys().next().value);
    return c;
  }
  async data(e){
    e = await this.resolve(e);
    const c = await this.cluster(e.cluster), d = new DataView(c.body.buffer, c.body.byteOffset, c.body.byteLength);
    const w = c.ext ? 8 : 4, rd = i => c.ext ? Number(d.getBigUint64(i*w, true)) : d.getUint32(i*w, true);
    const a = rd(e.blob), b = rd(e.blob + 1);
    return c.body.subarray(a, b);
  }
  async mainEntry(){ if (this.mainPage === 0xffffffff) return null; return this.resolve(await this.entryByUrlIndex(this.mainPage)); }
}
