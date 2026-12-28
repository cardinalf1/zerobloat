/* ---------- the levels inside a subject ----------
   Subject > Unit > Chapter > Lesson. A unit is one entry of the official syllabus (name and marks), a chapter is one topic in it,
   a lesson is one sitting. A module is only the file chapters arrive in: never a level, and never shown as one.
   A chapter says where it belongs with `unit`. Older modules don't, so subjUnits works it out from what they do have
   (`group`, the chapter's syllabus wording, or the only unit the module covers). Nothing here is saved: progress stays on module id + chapter id. */
function unitName(raw){   // "Unit 3: Production" and "3. Production" are the unit Production with the label Unit 3
  const s = String(raw || '').trim(), m = /^unit\s*(\d+|[ivxl]+)\s*[:.)–—-]\s*(\S.*)$/i.exec(s) || /^(\d+)\s*[.):]\s+(\S.*)$/.exec(s);
  return m ? {label: 'Unit ' + m[1].toUpperCase(), name: m[2]} : {label: '', name: s};
}
const sameUnit = (a, b) => slug(a.name) === slug(b.name) && (!a.label || !b.label || a.label === b.label);
const slugIn = (big, small) => small.length > 3 && ('-' + big + '-').includes('-' + small + '-');
/* fills S.units and c._unit, and puts S.chapters in syllabus order (chapters with no unit go last) */
function subjUnits(S){
  const list = Array.isArray(S.syllabus) ? S.syllabus : [];
  const U = list.map(u => ({...unitName(u.unit || u.title), marks: u.marks, syl: u, sec: '', chapters: []})).filter(u => u.name), real = U.slice();
  const find = raw => { const n = unitName(raw), k = slug(n.name); if (!k) return null;
    return U.find(u => sameUnit(u, n)) || real.find(u => u.label && slug(u.label) === k) || real.find(u => slugIn(slug(u.name), k)) || real.find(u => k.startsWith(slug(u.name) + '-')); };
  const only = {};
  S._mods.forEach(m => { const L = (Array.isArray(m.syllabus) ? m.syllabus : []).filter(u => u.in_module); if (L.length === 1) only[m.id] = L[0].unit || L[0].title; });
  S.chapters.forEach(c => {
    const grp = String(c.group || '').split(' · '), said = c.unit ? String(c.unit).split(' · ')[0] : grp[grp.length - 1];
    let u = find(said);
    if (!u && said.trim()) { u = {...unitName(said), sec: '', off: !!real.length, chapters: []}; U.push(u); }   // off: a heading of its own that the syllabus doesn't list
    if (!u && c.syllabus) { const k = slug(c.syllabus).slice(0, 40); u = k && real.find(x => slug(x.syl.text || x.syl.md).includes(k)); }
    if (!u && only[c._mid]) u = find(only[c._mid]);
    c._unit = u || null; if (u && grp.length > 1 && !c.unit) u.sec = grp[0];
  });
  const at = c => c._unit ? U.indexOf(c._unit) : U.length;
  S.chapters.sort((a, b) => at(a) - at(b));
  S.chapters.forEach((c, i) => { if (c._unit) c._unit.chapters.push([c, i]); });
  const ids = new Set();
  U.forEach(u => { let id = slug(u.name) || 'unit'; while (ids.has(id)) id += '-2'; ids.add(u.id = id); });
  S.units = U;
}
/* what to draw: units that have chapters, then whatever belongs to none. No units at all: one group with no heading */
function unitGroups(m){
  const g = (m.units || []).filter(u => u.chapters.length), rest = m.chapters.map((c, i) => [c, i]).filter(([c]) => !c._unit);
  return rest.length ? [...g, {id: '', label: '', name: g.length ? 'Other chapters' : '', loose: true, sec: '', chapters: rest}] : g;
}
const unitTag = u => u.loose || u.off ? '' : [u.label || 'Unit', u.sec].filter(Boolean).join(' · ');
const nOf = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const lessonsIn = m => m.chapters.reduce((s, c) => s + c.submodules.length, 0);
function levelCount(m){ const u = (m.units || []).filter(u => u.chapters.length && !u.off).length; return [u && nOf(u, 'unit'), nOf(m.chapters.length, 'chapter'), nOf(lessonsIn(m), 'lesson')].filter(Boolean).join(' · '); }
function unitHead(m, u){
  if (!u.name) return '';
  let n = 0, r = 0; u.chapters.forEach(([c]) => { n += c.submodules.length; r += c.submodules.filter(s => P.read[ck(m, c) + '/' + s.id]).length; });
  return `<header class="unit" id="unit-${esc(u.id)}"><div>${unitTag(u) ? `<div class="lv">${esc(unitTag(u))}</div>` : ''}<h2>${inline(u.name)}</h2></div><span class="spacer"></span><span class="small muted">${nOf(u.chapters.length, 'chapter')}${n ? ` · ${pct(r, n)}% read` : ''}</span>${u.marks != null ? `<span class="pill">${esc(u.marks)} marks</span>` : ''}</header>`;
}
/* the unit in the crumbs: syllabus names can be a whole sentence */
function unitCrumb(m, c){ const u = c._unit; if (!u) return []; const s = u.label || (u.name.length > 24 ? u.name.slice(0, 22).trim() + '…' : u.name); return [[s, `#/m/${m.id}/u/${u.id}`]]; }
/* two files can bring a chapter with the same name: then, and only then, say which file each came from */
const twin = (m, c) => m.chapters.some(x => x !== c && slug(x.title) === slug(c.title));
