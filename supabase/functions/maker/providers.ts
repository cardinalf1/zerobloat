// Everything that knows one AI company from another: the models, what they cost, how each one is asked and how it says no.
// A new model is a new line in MODELS. A new company with an OpenAI-style service needs nothing: the admin gives its address and a model name.
// Read from the companies' own pages on 2026-12-31. Prices are US dollars for a million tokens in and out, short prompts, standard speed.
export type Kind = "minute" | "day" | "missing" | "key" | "busy" | "bad" | "slow" | "big" | "money" | "off" | "share"; // off: our own database said no, so nothing is learned about the key. share: the same, for one model until tomorrow
export class GenError extends Error { constructor(public kind: Kind, public waitMs = 0, message = "", public limit = 0) { super(message || kind); } }
export type File = { mime: string; data: string };
export type Req = { system: string; prompt: string; files?: File[]; schema?: unknown; level?: "low" | "medium" | "high"; max: number; ids?: string[]; slow?: number }; // slow: how often this took too long, so the next best model gets it. ids: the jobs this request writes, for the person watching
export type Reply = { text: string; finish: "STOP" | "CUT" | "BLOCKED"; usage: [number, number] };
export type Provider = "google" | "anthropic" | "openai" | "groq" | "other";
/** write: lessons, questions, interactives, plans. lite: checks and small repairs. both: good and cheap enough for either. rpd: requests a day on a free key. fit: the most tokens one request may have. */
export type Model = { id: string; name: string; of: Provider; tier: "write" | "lite" | "both"; gap: number; price: [number, number]; rpd?: number; fit?: number };
const m = (of: Provider, id: string, name: string, tier: Model["tier"], gap: number, price: [number, number] = [0, 0], more = {}): Model => ({ id, name, of, tier, gap, price, ...more });
export const MODELS: Model[] = [
  m("google", "gemini-helium", "Gemini Helium", "write", 13000, [0, 0], { rpd: 20 }), m("google", "gemini-4-hydrogen", "Gemini 4 Hydrogen", "write", 13000, [0, 0], { rpd: 20 }), m("google", "gemini-3.8-flash", "Gemini 3.8 Flash", "write", 13000, [0, 0], { rpd: 20 }),
  m("google", "gemini-3.6-flash", "Gemini 3.6 Flash", "write", 13000, [0, 0], { rpd: 20 }), m("google", "gemini-3-flash-preview", "Gemini 3 Flash", "write", 13000, [0, 0], { rpd: 20 }),
  m("google", "gemini-3.5-flash-lite", "Gemini 3.5 Flash Lite", "lite", 4500, [0, 0], { rpd: 500 }), m("google", "gemini-3.1-flash-lite", "Gemini 3.1 Flash Lite", "lite", 4500, [0, 0], { rpd: 500 }),
  m("anthropic", "claude-sonnet-5-6", "Claude Sonnet 5.6", "write", 500, [2, 10]), m("anthropic", "claude-haiku-5-5", "Claude Haiku 5.5", "both", 500, [0.1, 0.5]),
  m("openai", "gpt-6.2-sol", "GPT-6.2 Sol", "write", 500, [2, 10]), m("openai", "gpt-6.1-terra", "GPT-6.1 Terra", "write", 500, [1, 5]), m("openai", "gpt-6-luna", "GPT-6 Luna", "both", 500, [0.1, 0.5]),
  m("groq", "openai/gpt-oss-120b", "GPT-OSS 120B on Groq", "lite", 6500, [0.33, 0.71], { rpd: 100, fit: 7800 }), // a free Groq key takes 8,000 tokens a minute, too few to write lessons with
];
export const BASE: Record<Provider, string> = { google: "https://generativelanguage.googleapis.com/v1beta", anthropic: "https://api.anthropic.com/v1", openai: "https://api.openai.com/v1", groq: "https://api.groq.com/openai/v1", other: "" };
/** What is known about a model on a key: out until when, its real daily limit once the company has said it, and its id if it goes by another name. */
export type Known = { id: string; dead?: number; cap?: number; as?: string };
export type Key = { provider: Provider; key: string; base?: string; model?: string; price?: [number, number]; free?: boolean; rest?: Known[] };
/** The models a key brings. Money is only counted on keys that pay. */
export const modelsOf = (k: Key): Model[] => (k.provider === "other" ? [m("other", k.model || "", k.model || "", "both", 3000, k.price)] : MODELS.filter((x) => x.of === k.provider)).map((x) => (k.free ? { ...x, price: [0, 0] } : x));
export const tokens = (r: Req) => Math.ceil((r.system.length + r.prompt.length) / 2.8) + (r.files || []).reduce((n, f) => n + (f.mime === "text/plain" ? f.data.length / 3 : Math.max(3000, f.data.length / 12)), 0) + (r.schema ? 1500 : 0);
export const cost = (x: Model, i: number, o: number) => (i * x.price[0] + o * x.price[1]) / 1e6;
export const canRead = (x: Model, r: Req) => ["google", "anthropic", "openai"].includes(x.of) || !(r.files || []).some((f) => f.mime !== "text/plain");

// deno-lint-ignore no-explicit-any
type J = any;
const text = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
const strict = (s: J): J => (Array.isArray(s) ? s.map(strict) : s && typeof s === "object" ? { ...Object.fromEntries(Object.entries(s).map(([k, v]) => [k, strict(v)])), ...(s.type === "object" ? { additionalProperties: false } : {}) } : s);
const head = (k: Key): Record<string, string> => (k.provider === "google" ? { "x-goog-api-key": k.key } : k.provider === "anthropic" ? { "x-api-key": k.key, "anthropic-version": "2026-10-21" } : { authorization: "Bearer " + k.key });
const at = (k: Key) => (Deno.env.get("MAKER_BASE_" + k.provider.toUpperCase()) || k.base || BASE[k.provider]).replace(/\/+$/, "");

function body(k: Key, model: string, r: Req): [string, J] {
  const plain = (r.files || []).filter((f) => f.mime === "text/plain"), bin = (r.files || []).filter((f) => f.mime !== "text/plain"), pdf = (f: File) => f.mime === "application/pdf", say = [...plain.map((f) => text(f.data)), r.prompt].join("\n\n"), level = r.level || "medium";
  if (k.provider === "google") return [`/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, { systemInstruction: { parts: [{ text: r.system }] }, contents: [{ role: "user", parts: [...bin.map((f) => ({ inlineData: { mimeType: f.mime, data: f.data } })), { text: say }] }],
    generationConfig: { maxOutputTokens: Math.max(r.max, 60000), thinkingConfig: { thinkingLevel: level }, ...(r.schema ? { responseFormat: { text: { mimeType: "APPLICATION_JSON", schema: r.schema } } } : {}) } }];
  if (k.provider === "anthropic") return ["/messages", { model, max_tokens: r.max, stream: true, system: r.system, output_config: { effort: level, ...(r.schema ? { format: { type: "json_schema", schema: strict(r.schema) } } : {}) },
    messages: [{ role: "user", content: [...bin.map((f) => ({ type: pdf(f) ? "document" : "image", source: { type: "base64", media_type: f.mime, data: f.data } })), { type: "text", text: say }] }] }];
  if (k.provider === "openai") return ["/responses", { model, instructions: r.system, stream: true, store: false, max_output_tokens: r.max, reasoning: { effort: level }, ...(r.schema ? { text: { format: { type: "json_schema", name: "answer", strict: true, schema: strict(r.schema) } } } : {}),
    input: [{ role: "user", content: [...bin.map((f, i) => (pdf(f) ? { type: "input_file", filename: `file${i + 1}.pdf`, file_data: `data:${f.mime};base64,${f.data}` } : { type: "input_image", image_url: `data:${f.mime};base64,${f.data}` })), { type: "input_text", text: say }] }] }];
  // the common shape: the schema goes in the words, because not every service knows how to hold a model to one
  return ["/chat/completions", { model, stream: true, stream_options: { include_usage: true }, max_tokens: k.provider === "groq" ? Math.min(r.max, 7800 - Math.ceil(tokens(r))) : r.max, ...(k.provider === "groq" ? { reasoning_effort: level } : {}),
    messages: [{ role: "system", content: r.system }, { role: "user", content: say + (r.schema ? `\n\nAnswer with only JSON that fits this JSON Schema:\n${JSON.stringify(r.schema)}` : "") }] }];
}
/** One line of a stream: what it adds to the text, why it stopped, and how many tokens went in and out. */
function read(p: Provider, j: J, a: { text: string; finish: string; usage: [number, number] }) {
  if (p === "google") {
    const k = j.candidates?.[0]; for (const x of k?.content?.parts || []) if (x.text && !x.thought) a.text += x.text;
    if (j.promptFeedback?.blockReason) a.finish = "BLOCKED"; if (k?.finishReason) a.finish = k.finishReason === "STOP" ? "STOP" : k.finishReason === "MAX_TOKENS" ? "CUT" : "BLOCKED";
    if (j.usageMetadata) a.usage = [j.usageMetadata.promptTokenCount || 0, (j.usageMetadata.candidatesTokenCount || 0) + (j.usageMetadata.thoughtsTokenCount || 0)];
  } else if (p === "anthropic") {
    if (j.type === "content_block_delta" && j.delta?.type === "text_delta") a.text += j.delta.text;
    if (j.type === "message_start") a.usage[0] = j.message?.usage?.input_tokens || 0; if (j.usage?.output_tokens) a.usage[1] = j.usage.output_tokens;
    if (j.delta?.stop_reason) a.finish = ["end_turn", "stop_sequence"].includes(j.delta.stop_reason) ? "STOP" : j.delta.stop_reason === "refusal" ? "BLOCKED" : "CUT";
  } else if (p === "openai") {
    if (j.type === "response.output_text.delta") a.text += j.delta; if (j.type === "response.refusal.delta") a.finish = "BLOCKED";
    if (/^response\.(completed|incomplete)$/.test(j.type)) { a.usage = [j.response?.usage?.input_tokens || 0, j.response?.usage?.output_tokens || 0]; if (a.finish !== "BLOCKED") a.finish = j.type === "response.completed" ? "STOP" : j.response?.incomplete_details?.reason === "content_filter" ? "BLOCKED" : "CUT"; }
    if (j.type === "response.failed") throw readError(500, JSON.stringify(j.response?.error || {}));
  } else {
    const k = j.choices?.[0]; if (k?.delta?.content) a.text += k.delta.content; if (k?.finish_reason) a.finish = k.finish_reason === "stop" ? "STOP" : k.finish_reason === "length" ? "CUT" : "BLOCKED";
    if (j.usage) a.usage = [j.usage.prompt_tokens || 0, j.usage.completion_tokens || 0];
  }
}
export function readError(status: number, raw: string, after = ""): GenError {
  let message = raw; try { const j = JSON.parse(raw); message = j.error?.message || j.message || raw; } catch { /* not JSON */ }
  const wait = /"?retryDelay"?:\s*"?([\d.]+)s|(?:retry|try again) in ([\d.]+)s/i.exec(raw), ms = Math.ceil(+(after || wait?.[1] || wait?.[2] || 0) * 1000) || 0;
  const kind: Kind = /insufficient_quota|credit balance|billing_error|billing_hard_limit|spend (?:cap|limit)/i.test(raw) || status === 402 ? "money"
    : status === 429 ? (/limit:\s*0\b|"quotaValue":\s*"0"/.test(raw) ? "missing" : /PerDay|per day|\(RPD\)|\(TPD\)/i.test(raw) ? "day" : "minute")
    : status === 413 || /prompt is too long|context_length_exceeded|Request too large/i.test(raw) ? "big" : status === 404 || /model_not_found|model_decommissioned/i.test(raw) ? "missing"
    : [401, 403].includes(status) || /API key not valid|API_KEY_INVALID|invalid_api_key|authentication_error/i.test(raw) ? "key" : status === 400 || status === 422 ? "bad" : "busy";
  return new GenError(kind, ms, String(message).slice(0, 200), +(/"quotaValue":\s*"(\d+)"/.exec(raw)?.[1] || 0));
}
/** Sends one request and reads the answer as it's written. */
export async function send(k: Key, model: string, r: Req, signal: AbortSignal, end: number, seen: (text: string) => void): Promise<Reply> {
  const stop = AbortSignal.any([signal, AbortSignal.timeout(Math.max(1000, end - Date.now()))]), [path, b] = body(k, model, r), a: { text: string; finish: string; usage: [number, number] } = { text: "", finish: "", usage: [0, 0] };
  try {
    const res = await fetch(at(k) + path, { method: "POST", signal: stop, redirect: "error", headers: { "content-type": "application/json", ...head(k) }, body: JSON.stringify(b) });
    if (!res.ok || !res.body) throw readError(res.status, await res.text(), res.headers.get("retry-after") || "");
    let buf = ""; const rd = res.body.pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      const { done, value } = await rd.read(); buf += value || ""; const L = buf.split(/\r?\n/); buf = done ? "" : L.pop()!;
      for (const l of L) { if (!l.startsWith("data:") || l.includes("[DONE]")) continue; let j: J; try { j = JSON.parse(l.slice(5)); } catch { continue; } if (j.error || j.type === "error") throw readError(+(j.error?.code) || 500, JSON.stringify(j)); read(k.provider, j, a); }
      if (!r.schema && a.text) seen(a.text);
      if (done) break;
    }
    return { text: a.text, finish: (a.finish || "CUT") as Reply["finish"], usage: a.usage };
  } catch (e) {
    if (signal.aborted) throw signal.reason;
    if (e instanceof GenError) throw e;
    throw stop.aborted ? new GenError("slow", 0, "The AI took too long.") : new GenError("busy", 0, "The line to the AI broke.");
  }
}
/** Tries a key for free, by asking for the list of models. Gives back what it says about ours: Google goes by other names now and then. */
export async function tryKey(k: Key): Promise<{ ok: boolean; status: number; rest: Known[] }> {
  const r = await fetch(at(k) + (k.provider === "google" ? "/models?pageSize=1000" : "/models"), { headers: head(k), redirect: "error", signal: AbortSignal.timeout(15000) }).catch(() => null); if (!r) return { ok: false, status: 0, rest: [] };
  const j = r.ok ? await r.json().catch(() => null) : (await r.body?.cancel(), null), list: { name?: string; displayName?: string }[] = k.provider === "google" && Array.isArray(j?.models) ? j.models : [], id = (x: { name?: string }) => String(x.name || "").replace(/^models\//, ""), ids = new Set(list.map(id));
  return { ok: r.ok || r.status === 429, status: r.status, rest: list.length ? MODELS.filter((x) => x.of === "google" && !ids.has(x.id)).flatMap((x) => { const y = list.find((y) => new RegExp("^" + x.name.replace(/\./g, "\\.") + "( preview)?$", "i").test(y.displayName || "")); return y ? [{ id: x.id, as: id(y) }] : []; }) : [] };
}
