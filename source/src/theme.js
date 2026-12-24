/* zeroBloat themes. Runs in <head> before anything paints, so a saved theme never flashes the default first.
   A theme sets every colour token, its type, corners and page texture, plus a "style" that changes how the app
   is built up: the logo, buttons, cards, headings, shadows and motion (see html[data-style=...] in app.css).
   Your own themes (Settings > Build your own) live in localStorage under zb_custom_themes.
   The app reads window.ZBT; nothing here touches modules, progress or backups. */
(function(){
const K = ['bg','bg2','card','card2','line','line2','text','strong','muted','dim','acc','acc-t','on-acc','acc2','ok','bad','warn','c1','c2','c3','c4','c5','hl'];
const BRIC = '"Bricolage",Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif';
const MONO = '"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
const INTER = 'Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif';
const DISP = '"Inter Display",Inter,sans-serif';
const FONTS = {bricolage: [BRIC, BRIC, '84%'], inter: [INTER, DISP, '100%'], mono: [MONO, MONO, '100%'], mixed: [INTER, MONO, '100%']};
const grid = c => `linear-gradient(${c} 1px,transparent 1px),linear-gradient(90deg,${c} 1px,transparent 1px)`;
const dots = c => `radial-gradient(${c} 1px,transparent 1.5px)`;
const TEX = {
  grid: (c) => [grid(c), '28px 28px'], dots: (c) => [dots(c), '22px 22px'], lines: (c) => [`linear-gradient(${c} 1px,transparent 1px)`, '100% 32px'],
  scan: (c) => [`repeating-linear-gradient(0deg,${c} 0 1px,transparent 1px 4px)`, 'auto'], none: () => ['none', 'auto']
};
/* the shape of each style: font, corners, texture */
const STYLE = {
  chalk: {font: 'bricolage', r: '16px', pill: '999px', tex: 'grid'},
  paper: {font: 'bricolage', r: '14px', pill: '999px', tex: 'lines'},
  pop:   {font: 'bricolage', r: '20px', pill: '999px', tex: 'dots'},
  glow:  {font: 'inter', r: '14px', pill: '999px', tex: 'dots'},
  rice:  {font: 'mixed', r: '8px', pill: '6px', tex: 'none'},
  brutal:{font: 'mono', r: '0px', pill: '0px', tex: 'none'},
  graph: {font: 'inter', r: '12px', pill: '9px', tex: 'grid'}
};
/* colour helpers (custom themes and missing tokens are derived from a few picks) */
const hex = h => { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h.slice(0, 6), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
const lum = h => { const [r, g, b] = hex(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const alpha = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };
/* dark mode / light mode for every theme. Official pairs where the theme has one (Catppuccin, Solarized, Gruvbox,
   Rosé Pine, Tokyo Night, Everforest, One, Nord); everything else is flipped by keeping each colour's hue and swapping its lightness. */
const hsl = h => { let [r, g, b] = hex(h).map(v => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let s = 0, hh = 0;
  if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh /= 6; }
  return [hh, s, l]; };
const fromHsl = (h, s, l) => { const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return toHex([f(0), f(8), f(4)].map(v => v * 255)); };
const NEUTRAL = {toLight: {bg: .965, bg2: .925, card: .995, card2: .94, line: .86, line2: .74, text: .2, muted: .4, dim: .56},
                 toDark: {bg: .1, bg2: .075, card: .135, card2: .175, line: .22, line2: .3, text: .9, muted: .68, dim: .5}};
function flip(p, toDark){
  const q = {}, N = NEUTRAL[toDark ? 'toDark' : 'toLight'];
  for (const k in N) { if (!p[k]) continue; const [h, s] = hsl(p[k]); q[k] = fromHsl(h, Math.min(s, k === 'text' || k === 'muted' || k === 'dim' ? .3 : .28), N[k]); }
  const ac = c => { if (!c) return c; const [h, s, l] = hsl(c); if (s < .08) return fromHsl(h, s, 1 - l); return toDark ? fromHsl(h, Math.min(s, .85), Math.max(l, .68)) : fromHsl(h, Math.min(s, .7), Math.min(l, .42)); };
  ['acc', 'acc2', 'ok', 'bad', 'warn'].forEach(k => q[k] = ac(p[k]));
  q.cs = (p.cs || []).map(ac);
  return q;
}
const L = (bg, bg2, card, card2, line, line2, text, muted, dim, acc, acc2, ok, bad, warn, cs, extra) => Object.assign({bg, bg2, card, card2, line, line2, text, muted, dim, acc, acc2, ok, bad, warn, cs}, extra || {});
const LATTE = L('#EFF1F5','#DCE0E8','#E6E9EF','#DCE0E8','#CCD0DA','#BCC0CC','#4C4F69','#6C6F85','#8C8FA1','#8839EF','#EA76CB','#40A02B','#D20F39','#DF8E1D',['#1E66F5','#FE640B','#40A02B','#8839EF','#179299'],{'on-acc':'#EFF1F5'});
const MOCHA = L('#1E1E2E','#11111B','#181825','#313244','#313244','#45475A','#CDD6F4','#A6ADC8','#7F849C','#CBA6F7','#F5C2E7','#A6E3A1','#F38BA8','#F9E2AF',['#89B4FA','#FAB387','#A6E3A1','#CBA6F7','#94E2D5'],{'on-acc':'#1E1E2E'});
const PAIR = {
  mocha: LATTE, macchiato: LATTE, frappe: LATTE, latte: MOCHA,
  solarized: L('#002B36','#00212B','#073642','#0B4251','#0E4A5A','#2A5D6B','#93A1A1','#839496','#586E75','#268BD2','#D33682','#859900','#DC322F','#B58900',['#268BD2','#CB4B16','#859900','#6C71C4','#2AA198'],{'on-acc':'#002B36',strong:'#EEE8D5'}),
  gruvbox: L('#FBF1C7','#F2E5BC','#F9F5D7','#EBDBB2','#D5C4A1','#BDAE93','#3C3836','#665C54','#928374','#B57614','#AF3A03','#79740E','#9D0006','#B57614',['#076678','#AF3A03','#79740E','#8F3F71','#427B58'],{'on-acc':'#FBF1C7'}),
  rosepine: L('#FAF4ED','#F2E9E1','#FFFAF3','#F2E9E1','#DFDAD9','#CECACD','#575279','#797593','#9893A5','#D7827E','#907AA9','#56949F','#B4637A','#EA9D34',['#286983','#EA9D34','#56949F','#907AA9','#B4637A'],{'on-acc':'#FAF4ED'}),
  tokyo: L('#E1E2E7','#D0D5E3','#E9E9ED','#D6D8DF','#C4C8DA','#A8AECB','#3760BF','#6172B0','#8990B3','#2E7DE9','#9854F1','#587539','#F52A65','#8C6C3E',['#007197','#B15C00','#587539','#9854F1','#118C74'],{'on-acc':'#E1E2E7'}),
  everforest: L('#FDF6E3','#F4F0D9','#FFFBEF','#EFEBD4','#E6E2CC','#BDC3AF','#5C6A72','#829181','#A6B0A0','#8DA101','#35A77C','#8DA101','#F85552','#DFA000',['#3A94C5','#F57D26','#8DA101','#DF69BA','#35A77C'],{'on-acc':'#FDF6E3'}),
  onedark: L('#FAFAFA','#F0F0F1','#FFFFFF','#EAEAEB','#DBDBDC','#C2C2C3','#383A42','#696C77','#A0A1A7','#4078F2','#A626A4','#50A14F','#E45649','#C18401',['#4078F2','#986801','#50A14F','#A626A4','#0184BC'],{'on-acc':'#FFFFFF'}),
  nord: L('#ECEFF4','#E5E9F0','#F6F8FB','#E5E9F0','#D8DEE9','#C2CAD8','#2E3440','#4C566A','#7B8597','#5E81AC','#B48EAD','#5E8A4A','#BF616A','#B0862C',['#5E81AC','#D08770','#5E8A4A','#B48EAD','#4C8F8F'],{'on-acc':'#ECEFF4'})
};
/* full token set from a palette; any token you leave out is worked out from bg, text and the accents */
function tokens(p){
  const dark = lum(p.bg) < .3, d = dark ? '#000000' : '#ffffff';
  const c = {
    bg: p.bg, bg2: p.bg2 || mix(p.bg, d, dark ? .25 : .03), card: p.card || mix(p.bg, p.text, dark ? .05 : .0), card2: p.card2 || mix(p.bg, p.text, dark ? .1 : .05),
    line: p.line || mix(p.bg, p.text, dark ? .14 : .13), line2: p.line2 || mix(p.bg, p.text, dark ? .24 : .24), text: p.text, strong: p.strong || mix(p.text, dark ? '#ffffff' : '#000000', .4),
    muted: p.muted || mix(p.text, p.bg, .32), dim: p.dim || mix(p.text, p.bg, .52), acc: p.acc, 'acc-t': p.accT || p.acc,
    'on-acc': p['on-acc'] || (lum(p.acc) > .4 ? mix(p.bg, '#000000', dark ? .2 : .85) : '#ffffff'), acc2: p.acc2 || p.acc, ok: p.ok, bad: p.bad, warn: p.warn || p.acc,
    c1: (p.cs || [])[0] || p.acc2 || p.acc, c2: (p.cs || [])[1] || p.bad, c3: (p.cs || [])[2] || p.acc, c4: (p.cs || [])[3] || p.ok, c5: (p.cs || [])[4] || p.acc2 || p.acc,
    hl: p.hl || alpha(p.acc, dark ? .28 : .3)
  };
  if (!p.card && !dark) c.card = '#ffffff';
  return c;
}
function make(t, mode){
  const st = STYLE[t.style] || STYLE.graph, f = FONTS[t.font || st.font] || FONTS.inter;
  const native = lum(t.p.bg) < .3, want = mode === 'dark' ? true : mode === 'light' ? false : native, flipped = want !== native;
  const p = flipped ? (PAIR[t.id] || flip(t.p, want)) : t.p;
  const c = tokens(p), tx = TEX[t.tex || st.tex] || TEX.none;
  const [paper, size] = t.paper && !flipped ? [t.paper, t.size] : tx(alpha(c.text, lum(c.bg) < .3 ? .035 : .07));
  return Object.assign({}, t, {fontKey: t.font || st.font, texKey: t.tex || st.tex, font: f[0], display: f[1], stretch: t.stretch || f[2], r: t.r || st.r, pill: t.pill || st.pill, paper, size, dark: lum(c.bg) < .3 ? 1 : 0, native: native ? 'dark' : 'light', flipped, c});
}
const P = (bg, bg2, card, card2, line, line2, text, muted, dim, acc, acc2, ok, bad, warn, cs, extra) => Object.assign({bg, bg2, card, card2, line, line2, text, muted, dim, acc, acc2, ok, bad, warn, cs}, extra || {});
const T = [
  /* zeroBloat originals */
  {id:'chalk', name:'Chalkboard', group:'zeroBloat', style:'chalk', blurb:'Green board, yellow chalk, dusty headings.',
   p: P('#12291F','#0E2219','#18352A','#1F4033','#2B4C3F','#3C6152','#E8EFE2','#A3BBAB','#6F8C7C','#F7C948','#8FD3F4','#93E2A9','#FF8F85','#F7C948',['#8FD3F4','#F59DB5','#F7C948','#A9E58C','#C9A8FF'],{strong:'#FFFFFF','on-acc':'#12291F'}), stretch:'78%'},
  {id:'notebook', name:'Notebook', group:'zeroBloat', style:'paper', blurb:'Ruled paper, a blue pen and a wavy underline.',
   p: P('#FAF8F1','#F1EEE3','#FFFFFF','#F5F2E8','#E3DDCA','#CEC6AE','#1F2A44','#56607A','#8A90A0','#2F5BD3','#D9443A','#1E7F4A','#C9372C','#A86500',['#2F5BD3','#D9443A','#1E7F4A','#A86500','#7A47C2'],{strong:'#0E1630',hl:'rgba(255,214,0,.40)'}),
   paper:'linear-gradient(90deg,transparent 63px,rgba(217,68,58,.28) 63px,rgba(217,68,58,.28) 65px,transparent 65px),linear-gradient(rgba(47,91,211,.09) 1px,transparent 1px)', size:'100% 32px', stretch:'84%'},
  {id:'bubblegum', name:'Bubblegum', group:'zeroBloat', style:'pop', blurb:'Loud pink, chunky shadows, buttons that squish. The default.',
   p: P('#FFF5F8','#FDE8EF','#FFFFFF','#FFF0F5','#F3D3DF','#2B1530','#2B1530','#7A5A72','#A88AA0','#E52E6E','#2E6FE0','#13865A','#D3343D','#B45F06',['#C81E5B','#2E6FE0','#13865A','#B45F06','#7C3AED'],{accT:'#C81E5B',strong:'#170A1C'})},
  {id:'grape', name:'Grape soda', group:'zeroBloat', style:'pop', blurb:'Purple fizz with orange pop-art shadows.',
   p: P('#1B1022','#150B1B','#26162F','#311D3C','#42284F','#FFB547','#F3E6F5','#BCA2C6','#866E91','#FFB547','#7FE0D0','#7FE0B0','#FF8A9B','#FFB547',['#7FE0D0','#FF8A9B','#FFB547','#B6E37A','#C8A6FF'],{'on-acc':'#1B1022'})},
  {id:'midnight', name:'Midnight', group:'zeroBloat', style:'glow', blurb:'Deep blue, soft neon glow for late sessions.',
   p: P('#0B1124','#080D1C','#121B36','#1A2547','#24315A','#34437A','#E2E8FF','#97A4CF','#66739E','#FFC857','#6FD3FF','#6EE7A8','#FF7D93','#FFC857',['#6FD3FF','#FF8FB1','#FFC857','#6EE7A8','#B9A2FF'],{'on-acc':'#0B1124'})},
  {id:'synthwave', name:'Synthwave', group:'zeroBloat', style:'glow', blurb:'Sunset pink and cyan. Very 1984. Very loud.',
   p: P('#1A1033','#140B28','#241645','#2E1C57','#3B2670','#5A3B9E','#F5E9FF','#C2A8E8','#8A72B8','#FF4FD8','#36E2F7','#6CF7B0','#FF6B8B','#FFD166',['#36E2F7','#FF4FD8','#FFD166','#6CF7B0','#B88CFF'],{'on-acc':'#1A1033'}), tex:'scan'},
  {id:'mono', name:'Brutal mono', group:'zeroBloat', style:'brutal', blurb:'Black, white, thick borders, hard shadows, all caps.',
   p: P('#000000','#0A0A0C','#0A0A0C','#141416','#3F3F46','#FFFFFF','#FFFFFF','#A1A1AA','#71717A','#FFFFFF','#E4E4E7','#FFFFFF','#FF5C5C','#D4D4D8',['#FFFFFF','#D4D4D8','#A1A1AA','#E4E4E7','#8B8B94'],{'on-acc':'#000000',hl:'rgba(255,255,255,.18)'})},
  {id:'classic', name:'Night graph', group:'zeroBloat', style:'graph', blurb:'The original zeroBloat 1.0 look.',
   p: P('#15171E','#181B23','#1C1F29','#232736','#2A2E3B','#383D4D','#ECEBE4','#A3A6B3','#6C7080','#F2D24B','#F2D24B','#63D9A8','#FF6B7A','#F2D24B',['#7AA7FF','#FF8F6B','#B49CFF','#63D9A8','#5CC8E8'],{'on-acc':'#15171E'})},
  /* the usual Linux ones: terminal-style ("rice") layout */
  {id:'mocha', name:'Catppuccin Mocha', group:'Linux favourites', style:'rice', blurb:'Soothing pastel, the dark one.',
   p: P('#1E1E2E','#11111B','#181825','#313244','#313244','#45475A','#CDD6F4','#A6ADC8','#7F849C','#CBA6F7','#F5C2E7','#A6E3A1','#F38BA8','#F9E2AF',['#89B4FA','#FAB387','#A6E3A1','#CBA6F7','#94E2D5'],{'on-acc':'#1E1E2E'})},
  {id:'macchiato', name:'Catppuccin Macchiato', group:'Linux favourites', style:'rice', blurb:'Pastel, a shade lighter than Mocha.',
   p: P('#24273A','#181926','#1E2030','#363A4F','#363A4F','#494D64','#CAD3F5','#A5ADCB','#8087A2','#C6A0F6','#F5BDE6','#A6DA95','#ED8796','#EED49F',['#8AADF4','#F5A97F','#A6DA95','#C6A0F6','#8BD5CA'],{'on-acc':'#24273A'})},
  {id:'frappe', name:'Catppuccin Frappé', group:'Linux favourites', style:'rice', blurb:'Muted pastel on slate.',
   p: P('#303446','#232634','#292C3C','#414559','#414559','#51576D','#C6D0F5','#A5ADCE','#838BA7','#CA9EE6','#F4B8E4','#A6D189','#E78284','#E5C890',['#8CAAEE','#EF9F76','#A6D189','#CA9EE6','#81C8BE'],{'on-acc':'#303446'})},
  {id:'latte', name:'Catppuccin Latte', group:'Linux favourites', style:'rice', blurb:'The light Catppuccin.',
   p: P('#EFF1F5','#DCE0E8','#E6E9EF','#DCE0E8','#CCD0DA','#BCC0CC','#4C4F69','#6C6F85','#8C8FA1','#8839EF','#EA76CB','#40A02B','#D20F39','#DF8E1D',['#1E66F5','#FE640B','#40A02B','#8839EF','#179299'],{'on-acc':'#EFF1F5'})},
  {id:'gruvbox', name:'Gruvbox', group:'Linux favourites', style:'rice', blurb:'Warm retro browns and that yellow.',
   p: P('#282828','#1D2021','#32302F','#3C3836','#3C3836','#504945','#EBDBB2','#A89984','#928374','#FABD2F','#FE8019','#B8BB26','#FB4934','#FABD2F',['#83A598','#FE8019','#B8BB26','#D3869B','#8EC07C'],{'on-acc':'#282828'})},
  {id:'nord', name:'Nord', group:'Linux favourites', style:'rice', blurb:'Arctic blue-grey, calm and clean.',
   p: P('#2E3440','#272C36','#3B4252','#434C5E','#434C5E','#4C566A','#ECEFF4','#D8DEE9','#8A93A6','#88C0D0','#81A1C1','#A3BE8C','#BF616A','#EBCB8B',['#81A1C1','#D08770','#A3BE8C','#B48EAD','#8FBCBB'],{'on-acc':'#2E3440'})},
  {id:'dracula', name:'Dracula', group:'Linux favourites', style:'rice', blurb:'Purple, pink and vampire green.',
   p: P('#282A36','#21222C','#2D2F3D','#44475A','#44475A','#6272A4','#F8F8F2','#BFC3D9','#6272A4','#BD93F9','#FF79C6','#50FA7B','#FF5555','#F1FA8C',['#8BE9FD','#FFB86C','#50FA7B','#FF79C6','#BD93F9'],{'on-acc':'#282A36'})},
  {id:'tokyo', name:'Tokyo Night', group:'Linux favourites', style:'rice', blurb:'Neon city lights after midnight.',
   p: P('#1A1B26','#16161E','#1F2335','#292E42','#292E42','#414868','#C0CAF5','#A9B1D6','#565F89','#7AA2F7','#BB9AF7','#9ECE6A','#F7768E','#E0AF68',['#7DCFFF','#FF9E64','#9ECE6A','#BB9AF7','#1ABC9C'],{'on-acc':'#1A1B26'})},
  {id:'rosepine', name:'Rosé Pine', group:'Linux favourites', style:'rice', blurb:'All natural pine, faux fur and a bit of soho vibes.',
   p: P('#191724','#13111D','#1F1D2E','#26233A','#26233A','#403D52','#E0DEF4','#908CAA','#6E6A86','#EBBCBA','#C4A7E7','#9CCFD8','#EB6F92','#F6C177',['#9CCFD8','#F6C177','#31748F','#C4A7E7','#EB6F92'],{'on-acc':'#191724'})},
  {id:'everforest', name:'Everforest', group:'Linux favourites', style:'rice', blurb:'Soft forest greens, easy on tired eyes.',
   p: P('#2D353B','#232A2E','#343F44','#3D484D','#3D484D','#475258','#D3C6AA','#9DA9A0','#7A8478','#A7C080','#83C092','#A7C080','#E67E80','#DBBC7F',['#7FBBB3','#E69875','#A7C080','#D699B6','#83C092'],{'on-acc':'#2D353B'})},
  {id:'onedark', name:'One Dark', group:'Linux favourites', style:'rice', blurb:'The editor classic.',
   p: P('#282C34','#21252B','#2C313A','#353B45','#3E4451','#4B5263','#ABB2BF','#8C93A1','#5C6370','#61AFEF','#C678DD','#98C379','#E06C75','#E5C07B',['#61AFEF','#D19A66','#98C379','#C678DD','#56B6C2'],{'on-acc':'#282C34'})},
  {id:'solarized', name:'Solarized Light', group:'Linux favourites', style:'rice', blurb:'Precision colours on warm cream.',
   p: P('#FDF6E3','#EEE8D5','#FFFBEF','#EEE8D5','#E4DCC4','#93A1A1','#586E75','#657B83','#93A1A1','#268BD2','#D33682','#859900','#DC322F','#B58900',['#268BD2','#CB4B16','#859900','#6C71C4','#2AA198'],{'on-acc':'#FDF6E3',strong:'#073642'})}
];

function customs(){ try { return (JSON.parse(localStorage.getItem('zb_custom_themes') || '[]') || []).filter(t => t && t.id && t.p && t.p.bg); } catch(e) { return []; } }
let mode = 'auto';   /* auto = each theme as designed; dark / light = every theme in that mode */
function all(){ return T.concat(customs().map(t => Object.assign({group: 'Yours', blurb: 'Your own theme.'}, t))).map(t => make(t, mode)); }

function svgCur(w, body){ return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${w}' viewBox='0 0 ${w} ${w}'>${body}</svg>`)}")`; }
function cursors(t, on){
  const st = document.documentElement.style, c = t.c;
  if (!on) { ['--cur','--cur-hand'].forEach(k => st.removeProperty(k)); return; }
  const sq = t.style === 'brutal' || t.style === 'rice';
  const dot = (w, r, fill) => sq ? `<rect x='${w/2-r}' y='${w/2-r}' width='${2*r}' height='${2*r}' fill='${fill}' stroke='${c.bg}' stroke-width='1.6'/>` : `<circle cx='${w/2}' cy='${w/2}' r='${r}' fill='${fill}' stroke='${c.bg}' stroke-width='1.6'/>`;
  st.setProperty('--cur', `${svgCur(18, dot(18, 5, c.acc))} 9 9, auto`);
  st.setProperty('--cur-hand', `${svgCur(24, dot(24, 7, c.acc2) + (sq ? '' : `<circle cx='12' cy='12' r='2' fill='${c.bg}'/>`))} 12 12, pointer`);
}
let current = null, cursorOn = true, picked = false;
const DEFAULT = 'bubblegum';   /* Bubblegum (light) for anyone who hasn't picked a theme (Raghav, 2.0.2) */
function paint(t){
  const root = document.documentElement, st = root.style;
  for (const k of K) st.setProperty('--' + k, t.c[k]);
  st.setProperty('--font', t.font); st.setProperty('--display', t.display); st.setProperty('--stretch', t.stretch);
  st.setProperty('--r', t.r); st.setProperty('--pill', t.pill); st.setProperty('--paper', t.paper); st.setProperty('--paper-size', t.size);
  st.colorScheme = t.dark ? 'dark' : 'light'; root.dataset.theme = t.id; root.dataset.style = t.style || 'graph'; root.classList.toggle('light', !t.dark);
  cursors(t, cursorOn);
  const mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.content = t.c.bg;
  /* favicon: the zb mark in this theme's colours */
  const ic = document.querySelector('link[rel=icon]');
  if (ic) { const r = t.style === 'brutal' ? 0 : t.style === 'rice' ? 5 : 9;
    ic.href = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect x='3' y='3' width='26' height='26' rx='${r}' fill='${t.c.acc}' transform='rotate(-4 16 16)'/><text x='16' y='21.5' text-anchor='middle' font-family='Arial Black,Arial,sans-serif' font-weight='900' font-size='15' letter-spacing='-1' fill='${t.c['on-acc']}'>zb</text></svg>`); }
  try { window.dispatchEvent(new CustomEvent('zb-theme', {detail: t.id})); } catch(e) {}
}
function apply(id, opts){
  if (opts && opts.mode) mode = opts.mode;
  const list = all(), t = list.find(x => x.id === id) || list[0]; current = t;
  if (opts && 'cursor' in opts) cursorOn = !!opts.cursor;
  if (opts && opts.picked) picked = true;
  paint(t);
  try { localStorage.setItem('zb_theme', JSON.stringify({id: t.id, cursor: cursorOn, mode, picked})); } catch(e) {}
  changed(); return t;
}
/* preview a theme that isn't saved yet (the builder) */
function preview(def){ const t = make(Object.assign({id: 'preview', name: 'Preview'}, def), 'auto'); paint(t); return t; }
/* the moon/sun button: flip the theme you're on, and keep that mode for every theme after */
function setMode(m){ return apply(current ? current.id : DEFAULT, {mode: m}); }
function toggleMode(){ return setMode(current && current.dark ? 'light' : 'dark'); }
function saveCustom(def){
  const list = customs().filter(x => x.id !== def.id); list.push(def);
  try { localStorage.setItem('zb_custom_themes', JSON.stringify(list)); } catch(e) {}
  return apply(def.id, {picked: true});
}
function changed(){ if (window.ZBT && window.ZBT.onchange) window.ZBT.onchange(); }
/* settings that came from the account: put them in place without reporting them back as a change */
function restore(list, look){
  const f = window.ZBT.onchange; window.ZBT.onchange = null;
  if (list) try { localStorage.setItem('zb_custom_themes', JSON.stringify(list)); } catch(e) {}
  if (look) { picked = !!look.id; apply(look.id || DEFAULT, {mode: look.mode || 'auto', cursor: look.cursor !== false}); }
  window.ZBT.onchange = f;
}
function removeCustom(id){ try { localStorage.setItem('zb_custom_themes', JSON.stringify(customs().filter(x => x.id !== id))); } catch(e) {} if (current && current.id === id) { picked = false; apply(DEFAULT); } changed(); }
let saved = {};
try { saved = JSON.parse(localStorage.getItem('zb_theme') || '{}') || {}; } catch(e) {}
if (typeof saved.cursor === 'boolean') cursorOn = saved.cursor;
if (saved.mode === 'dark' || saved.mode === 'light') mode = saved.mode;
/* files saved before 2.0.2 have no picked flag: Chalkboard was the old default, so any other theme there was picked */
picked = saved.picked === true || (saved.picked === undefined && !!saved.id && saved.id !== 'chalk');
apply(picked ? saved.id : DEFAULT);
window.ZBT = {onchange: null, restore, saved: () => ({id: picked ? current.id : null, cursor: cursorOn, mode}), get themes(){ return all(); }, apply, preview, saveCustom, removeCustom, customs, styles: Object.keys(STYLE), fonts: Object.keys(FONTS), textures: Object.keys(TEX), tokens, current: () => current, cursor: () => cursorOn, mode: () => mode, picked: () => picked, DEFAULT, setMode, toggleMode};
})();
