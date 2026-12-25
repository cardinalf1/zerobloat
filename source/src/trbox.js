/* The translator's worker: Mozilla's Bergamot engine with one language loaded at a time. It gets bytes and text, and gives text back.
   in:  {id, engine: gz}  |  {id, load: 'en-hi', files: {model, lex, vocab} (gz)}  |  {id, text}        out: {id, ok, s} */
'use strict';
let M = null, service = null, model = null;
const unzip = async b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
// the engine asks for its matrix functions by these names; the versions inside the engine itself are used
const GEMM = {int8_prepare_a: 'int8PrepareAFallback', int8_prepare_b: 'int8PrepareBFallback', int8_prepare_b_from_transposed: 'int8PrepareBFromTransposedFallback', int8_prepare_b_from_quantized_transposed: 'int8PrepareBFromQuantizedTransposedFallback',
  int8_prepare_bias: 'int8PrepareBiasFallback', int8_multiply_and_add_bias: 'int8MultiplyAndAddBiasFallback', int8_select_columns_of_b: 'int8SelectColumnsOfBFallback'};
async function start(gz){
  const raw = await unzip(gz), n = new DataView(raw).getUint32(0, true), F = {}; let at = 4 + n;
  JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))).forEach(([name, size]) => { F[name] = raw.slice(at, at + size); at += size; });
  await new Promise((ok, no) => {
    self.Module = {
      onAbort: why => no(new Error(String(why))), onRuntimeInitialized: () => ok(), print: () => {}, printErr: () => {},
      instantiateWasm(info, accept){
        const gemm = Object.fromEntries(Object.entries(GEMM).map(([k, f]) => [k, (...a) => self.Module.asm[f](...a)]));
        WebAssembly.instantiate(F.wasm, {...info, wasm_gemm: gemm}).then(r => accept(r.instance)).catch(no); return {};
      }};
    const u = URL.createObjectURL(new Blob([F.js], {type: 'text/javascript'}));
    try { importScripts(u); } catch(e) { no(e); } URL.revokeObjectURL(u);
  });
  M = self.Module; service = new M.BlockingService({cacheSize: 0});
}
function put(buf, align){ const b = new Int8Array(buf), m = new M.AlignedMemory(b.byteLength, align); m.getByteArrayView().set(b); return m; }
const CONFIG = ['beam-size: 1', 'normalize: 1.0', 'word-penalty: 0', 'cpu-threads: 0', 'gemm-precision: int8shiftAlphaAll', 'skip-cost: true', 'alignment: soft', 'quiet: true', 'quiet-translation: true',
  'max-length-break: 128', 'mini-batch-words: 1024', 'workspace: 128', 'max-length-factor: 2.0', ''].join('\n');
async function load(gz){
  if (model) { model.delete(); model = null; }
  const [a, b, c] = await Promise.all([unzip(gz.model), unzip(gz.lex), unzip(gz.vocab)]), v = new M.AlignedMemoryList(); v.push_back(put(c, 64));
  model = new M.TranslationModel(CONFIG, put(a, 256), put(b, 64), v, null);
}
function translate(text){
  const inp = new M.VectorString(), opt = new M.VectorResponseOptions(); inp.push_back(text); opt.push_back({alignment: false, html: false, qualityScores: false});
  const r = service.translate(model, inp, opt), s = r.get(0).getTranslatedText(); r.delete(); inp.delete(); opt.delete(); return s;
}
let line = Promise.resolve();   // one job after another
onmessage = e => { const d = e.data; line = line.then(async () => {
  try { let s = ''; if (d.engine) await start(d.engine); else if (d.load) await load(d.files); else s = translate(d.text); postMessage({id: d.id, ok: true, s}); }
  catch(x) { postMessage({id: d.id, ok: false, s: String(x && x.message || x)}); }
}); };
