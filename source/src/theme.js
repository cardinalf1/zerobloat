/* zeroBloat themes. Runs in <head> before anything paints, so a saved theme never flashes the default first.
   Each theme sets every colour token the stylesheet uses, plus its type, corner radius and page texture.
   The app reads window.ZBT; nothing here touches modules, progress or backups. */
(function(){
const K = ['bg','bg2','card','card2','line','line2','text','strong','muted','dim','acc','acc-t','on-acc','acc2','ok','bad','warn','c1','c2','c3','c4','c5','hl'];
const BRIC = '"Bricolage",Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif';
const MONO = '"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
const INTER = 'Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif';
const grid = c => `linear-gradient(${c} 1px,transparent 1px),linear-gradient(90deg,${c} 1px,transparent 1px)`;
const T = [
  {id:'chalk', name:'Chalkboard', dark:1, blurb:'Green board, yellow chalk. The default.',
   font:BRIC, display:BRIC, stretch:'78%', r:'16px', pill:'999px', paper:grid('rgba(232,239,226,.035)'), size:'28px 28px',
   v:['#12291F','#0E2219','#18352A','#1F4033','#2B4C3F','#3C6152','#E8EFE2','#FFFFFF','#A3BBAB','#6F8C7C','#F7C948','#F7C948','#12291F','#8FD3F4','#93E2A9','#FF8F85','#F7C948','#8FD3F4','#F59DB5','#F7C948','#A9E58C','#C9A8FF','rgba(247,201,72,.28)']},
  {id:'notebook', name:'Notebook', dark:0, blurb:'Ruled paper and a blue pen.',
   font:BRIC, display:BRIC, stretch:'78%', r:'14px', pill:'999px', paper:'linear-gradient(90deg,transparent 63px,rgba(217,68,58,.28) 63px,rgba(217,68,58,.28) 65px,transparent 65px),linear-gradient(rgba(47,91,211,.09) 1px,transparent 1px)', size:'100% 32px',
   v:['#FAF8F1','#F1EEE3','#FFFFFF','#F5F2E8','#E3DDCA','#CEC6AE','#1F2A44','#0E1630','#56607A','#8A90A0','#2F5BD3','#2F5BD3','#FFFFFF','#D9443A','#1E7F4A','#C9372C','#A86500','#2F5BD3','#D9443A','#1E7F4A','#A86500','#7A47C2','rgba(255,214,0,.40)']},
  {id:'bubblegum', name:'Bubblegum', dark:0, blurb:'Loud pink, for when revision needs cheering up.',
   font:BRIC, display:BRIC, stretch:'78%', r:'20px', pill:'999px', paper:'radial-gradient(rgba(214,31,99,.10) 1.2px,transparent 1.6px)', size:'22px 22px',
   v:['#FFF5F8','#FDE8EF','#FFFFFF','#FFF0F5','#F3D3DF','#E7B5C8','#2B1530','#170A1C','#7A5A72','#A88AA0','#E52E6E','#C81E5B','#FFFFFF','#2E6FE0','#13865A','#D3343D','#B45F06','#C81E5B','#2E6FE0','#13865A','#B45F06','#7C3AED','rgba(255,79,139,.22)']},
  {id:'midnight', name:'Midnight', dark:1, blurb:'Deep blue for late sessions.',
   font:BRIC, display:BRIC, stretch:'78%', r:'16px', pill:'999px', paper:'radial-gradient(rgba(226,232,255,.07) 1px,transparent 1.4px)', size:'26px 26px',
   v:['#0B1124','#080D1C','#121B36','#1A2547','#24315A','#34437A','#E2E8FF','#FFFFFF','#97A4CF','#66739E','#FFC857','#FFC857','#0B1124','#6FD3FF','#6EE7A8','#FF7D93','#FFC857','#6FD3FF','#FF8FB1','#FFC857','#6EE7A8','#B9A2FF','rgba(255,200,87,.26)']},
  {id:'grape', name:'Grape soda', dark:1, blurb:'Purple with orange fizz.',
   font:BRIC, display:BRIC, stretch:'78%', r:'18px', pill:'999px', paper:grid('rgba(243,230,245,.035)'), size:'30px 30px',
   v:['#1B1022','#150B1B','#26162F','#311D3C','#42284F','#573668','#F3E6F5','#FFFFFF','#BCA2C6','#866E91','#FFB547','#FFB547','#1B1022','#7FE0D0','#7FE0B0','#FF8A9B','#FFB547','#7FE0D0','#FF8A9B','#FFB547','#B6E37A','#C8A6FF','rgba(255,181,71,.26)']},
  {id:'mono', name:'Mono', dark:1, blurb:'Black, white, monospace, square corners.',
   font:MONO, display:MONO, stretch:'100%', r:'0px', pill:'0px', paper:'none', size:'auto',
   v:['#000000','#0A0A0C','#0A0A0C','#141416','#27272A','#3F3F46','#FFFFFF','#FFFFFF','#A1A1AA','#71717A','#FFFFFF','#FFFFFF','#000000','#E4E4E7','#FFFFFF','#FF5C5C','#D4D4D8','#FFFFFF','#D4D4D8','#A1A1AA','#E4E4E7','#8B8B94','rgba(255,255,255,.18)']},
  {id:'classic', name:'Night graph', dark:1, blurb:'The original zeroBloat 1.0 look.',
   font:INTER, display:'"Inter Display",Inter,sans-serif', stretch:'100%', r:'12px', pill:'9px', paper:grid('rgba(122,167,255,.07)'), size:'28px 28px',
   v:['#15171E','#181B23','#1C1F29','#232736','#2A2E3B','#383D4D','#ECEBE4','#FFFFFF','#A3A6B3','#6C7080','#F2D24B','#F2D24B','#15171E','#F2D24B','#63D9A8','#FF6B7A','#F2D24B','#7AA7FF','#FF8F6B','#B49CFF','#63D9A8','#5CC8E8','rgba(242,210,75,.28)']}
].map(t => Object.assign(t, {c: Object.fromEntries(K.map((k, i) => [k, t.v[i]]))}));

function svgCur(w, body){ return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${w}' viewBox='0 0 ${w} ${w}'>${body}</svg>`)}")`; }
function cursors(t, on){
  const st = document.documentElement.style, c = t.c;
  if (!on) { ['--cur','--cur-hand'].forEach(k => st.removeProperty(k)); return; }
  const sq = t.id === 'mono';
  const dot = (w, r, fill) => sq ? `<rect x='${w/2-r}' y='${w/2-r}' width='${2*r}' height='${2*r}' fill='${fill}' stroke='${c.bg}' stroke-width='1.6'/>` : `<circle cx='${w/2}' cy='${w/2}' r='${r}' fill='${fill}' stroke='${c.bg}' stroke-width='1.6'/>`;
  st.setProperty('--cur', `${svgCur(18, dot(18, 5, c.acc))} 9 9, auto`);
  st.setProperty('--cur-hand', `${svgCur(24, dot(24, 7, c.acc2) + (sq ? '' : `<circle cx='12' cy='12' r='2' fill='${c.bg}'/>`))} 12 12, pointer`);
}
let current = null, cursorOn = true;
function apply(id, opts){
  const t = T.find(x => x.id === id) || T[0]; current = t;
  if (opts && 'cursor' in opts) cursorOn = !!opts.cursor;
  const root = document.documentElement, st = root.style;
  for (const k of K) st.setProperty('--' + k, t.c[k]);
  st.setProperty('--font', t.font); st.setProperty('--display', t.display); st.setProperty('--stretch', t.stretch);
  st.setProperty('--r', t.r); st.setProperty('--pill', t.pill); st.setProperty('--paper', t.paper); st.setProperty('--paper-size', t.size);
  st.colorScheme = t.dark ? 'dark' : 'light'; root.dataset.theme = t.id; root.classList.toggle('light', !t.dark);
  cursors(t, cursorOn);
  const mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.content = t.c.bg;
  try { localStorage.setItem('zb_theme', JSON.stringify({id: t.id, cursor: cursorOn})); } catch(e) {}
  return t;
}
let saved = {};
try { saved = JSON.parse(localStorage.getItem('zb_theme') || '{}') || {}; } catch(e) {}
if (typeof saved.cursor === 'boolean') cursorOn = saved.cursor;
apply(saved.id || 'chalk');
window.ZBT = {themes: T, apply, current: () => current, cursor: () => cursorOn};
})();
