/* ---------- modules from other people ----------
   Lessons are drawn with innerHTML, so a module file must never be able to put its own HTML or script into the page.
   Text fields are escaped where they are drawn (md, inline, esc, cleanHtml). Everything else (ids, colours, numbers, kinds)
   lands in attributes, so safeModule takes the HTML characters out of every field that isn't on the list below.
   Interactives keep their code: they run in a sandboxed frame that can't reach the page, its storage or the account. */
const SAFE_TEXT = new Set(('a about aliases authors blurb buckets caption cells chapter_title concept_tags def exam expected explanation expressions feedback front back group head headers ' +
  'hint hints items label latex md name note notes options paper passage prompt q reveal rows solution source source_note statement stem steps study_plan syllabus tags term terms text title topic unit why xLabel yLabel accepted answer').split(' '));
const SAFE_MAX = 40e6;   // characters of JSON, unpacked
const safeStr = s => s.replace(/[<>"'`&\u0000]/g, '');
function safeModule(m){
  const walk = (v, key, type) => {
    if (typeof v === 'string') {
      if (key === 'html') return type === 'interactive' || type === 'html' ? v : '';
      if (key === 'svg') return cleanHtml(v);
      if (key === 'src') return /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
      if (key === 'color') return /^[#\w(),.%\s-]{1,60}$/.test(v) ? v : '';
      if (key === 'id' || key === 'chapter' || key === 'lesson') return safeStr(v).replace(/[\/%?#]/g, '-');
      return SAFE_TEXT.has(key) ? v : safeStr(v);
    }
    if (Array.isArray(v)) return v.map(x => walk(x, key, type));
    if (v && typeof v === 'object') {
      const o = {};
      for (const k of Object.keys(v)) { const n = safeStr(k); if (!n || n === '__proto__' || n === 'constructor' || n === 'prototype') continue; o[n] = walk(v[k], n, v.type); }
      return o;
    }
    return v;
  };
  const out = walk(m, '', '');
  Object.keys(out).forEach(k => { if (k[0] === '_' && k !== '_mixed') delete out[k]; });   // the app's own bookkeeping never comes from a file
  return out;
}
