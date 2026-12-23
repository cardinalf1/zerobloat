// Compiles what zeroBloat takes from Blackbook into source/assets/. Run after changing anything in this folder:
//   npm install && npm run build
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, '../assets');
const modules = process.env.NODE_MODULES || join(here, 'node_modules');
const require = createRequire(join(modules, 'x.js'));
const esbuild = require('esbuild');
const LICENCE = 'MIT, see licenses/MIT-Blackbook.txt; source in source/blackbook/';

/* Blackbook's app-wide services, swapped for ones that talk to zeroBloat */
const swaps = { 'src/services/storage/index': 'adapt/storage.ts', 'src/services/telemetry/index': 'adapt/telemetry.ts', 'src/services/calculator/desmos': 'adapt/desmos.ts' };
const adapt = {
  name: 'adapt',
  setup(b) {
    b.onResolve({ filter: /^katex$/ }, () => ({ path: join(here, 'adapt/katex.ts') }));
    b.onResolve({ filter: /^\.\.?\// }, (a) => {
      const p = resolve(a.resolveDir, a.path);
      for (const [from, to] of Object.entries(swaps)) if (p === join(here, from) || `${p}/index` === join(here, from)) return { path: join(here, to) };
      return undefined;
    });
  },
};
const common = { bundle: true, minify: true, format: 'iife', target: 'es2020', charset: 'utf8', legalComments: 'none', nodePaths: [modules], plugins: [adapt], jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false' } };
const js = (entry, file, name, about) => esbuild.build({ ...common, entryPoints: [join(here, entry)], outfile: join(out, file), globalName: name, banner: { js: `/* ${about} (${LICENCE}) */` } });
await js('coach.ts', 'bb-coach.js', 'BBCoach', "AI coach from Blackbook, switched off: nothing calls it");
await js('engine.ts', 'bb-engine.js', 'BBEngine', "Blackbook's test builder");
await js('room.tsx', 'bb-room.js', undefined, "Blackbook's test room, with React and Zustand (MIT, see licenses/)");

/* styles: Tailwind makes the rules for the classes in use, then the dark palette is turned into a light one */
const { compile } = await import(join(modules, 'tailwindcss/dist/lib.mjs'));
const files = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []; });
const words = new Set([join(here, 'room.tsx'), ...files(join(here, 'src/components'))].flatMap((f) => readFileSync(f, 'utf8').split(/[\s'"`]+/)));
const tw = await compile('@import "tailwindcss";', { loadStylesheet: async (id) => ({ base: here, content: readFileSync(join(modules, id === 'tailwindcss' ? 'tailwindcss/index.css' : id), 'utf8') }) });
let css = tw.build([...words]);
const Z = { 50: '#09090b', 100: '#18181b', 200: '#27272a', 300: '#3f3f46', 400: '#52525b', 500: '#71717a', 600: '#a1a1aa', 700: '#d4d4d8', 800: '#e4e4e7', 900: '#f4f4f5', 950: '#fafafa' };
const vars = { white: '#18181b', black: '#ffffff', 'red-400': '#b91c1c', 'red-900': '#fca5a5', 'amber-200': '#78350f', 'amber-300': '#92400e', 'amber-400': '#b45309', 'amber-500': '#b45309', 'amber-900': '#fcd34d', 'amber-950': '#fef3c7', ...Object.fromEntries(Object.entries(Z).map(([k, v]) => [`zinc-${k}`, v])) };
const hex = { '27272a': '#d4d4d8', '0a0a0c': '#ffffff', '121215': '#ffffff', fafafa: '#18181b', '52525b': '#a1a1aa', '3f3f46': '#a1a1aa', '000000': '#ffffff', ffffff: '#18181b', '71717a': '#71717a', a1a1aa: '#52525b' };
css = css.replace(/([{;\s])((?:background-color|border-color|color|fill|stroke|--tw-[\w-]+):\s*)#([0-9a-f]{6})\b/gi, (m, a, p, h) => (hex[h.toLowerCase()] ? a + p + hex[h.toLowerCase()] : m));
css += `\n:root{${Object.entries(vars).map(([k, v]) => `--color-${k}:${v}`).join(';')}}\n` + readFileSync(join(here, 'room.css'), 'utf8');
writeFileSync(join(out, 'bb-room.css'), (await esbuild.transform(css, { loader: 'css', minify: true, target: 'chrome111' })).code);
for (const f of ['bb-coach.js', 'bb-engine.js', 'bb-room.js', 'bb-room.css']) console.log(f, Math.round(statSync(join(out, f)).size / 1024) + ' KB');
