// zeroBloat's own module maker. The engine (engine.ts) writes a module in small pieces with whichever AI companies zeroBloat has a key for, or with its owner's own keys (providers.ts).
// The database hands out the work and the keys (supabase/migrations/20261231080000_module_maker.sql). It is asked again before every single
// request, so Stop, a removed key or a spending limit works at once. When everything is used up, the module waits.
// Keys come out of the vault only here. They are never sent back, put in a log or included in an error.
// People can't send their own prompts through this: they fill in the subject and the syllabus, and the engine writes the prompts.
//
// A function may run for 150 seconds, so each call does one turn and saves. The open page starts the next turn at once, and a clock in the
// database does it when the page is closed. Needs no secrets of its own. Deploy with verify_jwt off: it checks the sign-in itself.
import { assemble, GenError, Halt, items, Later, makePlan, moduleId, Paused, Pool, run, type Call, type Project } from "./engine.ts";
import { cost, modelsOf, send as ask, tokens, tryKey, type Key, type Known, type Provider } from "./providers.ts";
import { walk } from "./boards.ts";
import { find, getFile, No, trySearch } from "./find.ts";
const env = (k: string) => Deno.env.get(k) || "";
const SOFT = +(env("MAKER_SOFT") || 45) * 1000, HARD = +(env("MAKER_HARD") || 135) * 1000, SCALE = +(env("MAKER_SCALE") || 1);   // no new request after SOFT, everything stops at HARD
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const send = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
class Say extends Error { constructor(message: string, public status = 400) { super(message); } }   // safe to show to the person
// deno-lint-ignore no-explicit-any
type J = any;

async function rpc(fn: string, args: J, auth?: string, apikey?: string): Promise<J> {   // no auth: as the server
  const k = env("SUPABASE_SERVICE_ROLE_KEY"), go = () => fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: apikey || k, authorization: auth || "Bearer " + k, "content-type": "application/json" }, body: JSON.stringify(args), signal: AbortSignal.timeout(20000) });
  let r = await go().catch(() => null); if (!r || r.status >= 502) { await r?.body?.cancel(); await new Promise((z) => setTimeout(z, 500)); r = await go().catch(() => { throw new Say("The database didn't answer.", 503); }); }   // once more, so a hiccup doesn't end a turn
  const t = await r.text(); let j: J = null; try { j = t ? JSON.parse(t) : null; } catch { /* said below */ }
  if (!r.ok) throw new Say(j?.message || "The database said no.", r.status);
  return j;
}

/* ---------- one turn on one module ---------- */
async function turn(t: J) {
  const at = Date.now(), p = t.p as Project, id = { p_run: t.run, p_lease: t.lease }, off = new AbortController();
  p.id = moduleId(p.brief); p.sources.forEach((s, i) => { s.data = t.files[i] || ""; });
  const strip = () => ({ ...p, sources: p.sources.map((s) => ({ ...s, data: "" })) });
  let had = -1; const lessons = () => p.jobs.filter((j) => (j.kind === "lesson" || j.kind === "cards") && j.state === "done").length;
  const save = async (how?: string, x: J = {}) => {
    if (how && p.stat) p.stat.secs += Math.round((Date.now() - at) / 1000);
    const n = lessons(), out = p.plan && how !== "done" && n !== had ? { p_out: assemble(p, true) } : {}; had = n;
    if (await rpc("svc_maker_save", { ...id, p_p: strip(), ...out, ...(how ? { p_how: how, p_rest: Object.fromEntries([...keys.keys()].map((k) => [k, pool.save(k)])), p_problems: pool.problems, ...x } : {}) }) === false) off.abort(new Halt("stop")); };
  const keys = new Map((t.keys as Key[]).map((k) => [k.provider, k]));
  const call: Call = async (m, r, signal) => {
    const hold = cost(m, tokens(r), r.max), s = await rpc("svc_maker_spend", { ...id, p_provider: m.of, p_hold: hold, p_model: m.id, p_cap: (m as typeof m & { cap?: number }).cap || m.rpd || 0 });
    if (s === "share") throw new GenError("share");   // the part of this model's day that modules may use is gone. The rest is kept for the admin's other AI work
    if (s === "money" || s === "gone") throw new GenError("off", s === "money" ? 6 * 3600000 : 7 * 86400000); if (s !== "ok") throw new Halt(s);
    if (r.ids) seen(r.ids, "", m.name); let usage: [number, number] | null = null;
    try { const out = await ask(keys.get(m.of)!, (m as typeof m & { as: string }).as, r, signal, at + HARD, (x) => r.ids && seen(r.ids, x, m.name)); usage = out.usage; return out; }
    // a request that was refused costs nothing. One that broke off half-way may have, so it counts in full
    catch (e) { if (!(e instanceof GenError) || ["slow", "busy"].includes(e.kind)) usage = [tokens(r), r.max]; throw e; }
    finally { if (hold) await rpc("svc_maker_paid", { p_run: t.run, p_provider: m.of, p_hold: hold, p_usd: usage ? cost(m, ...usage) : 0 }).catch(() => {}); }
  };
  // what's being written this moment, for the person watching
  let live: Record<string, string> = {}, sent = "";
  const seen = (ids: string[], text: string, model: string) => { // several pieces in one reply: the text belongs to the piece that began last
    ids.forEach((i) => { const j = p.jobs.find((j) => j.id === i); if (j) j.model = model; }); if (!text) return;
    const at = ids.length < 2 ? 0 : +([...text.matchAll(/^\W*@piece\W*(\d+)/gim)].pop()?.[1] || 1) - 1, from = text.search(/^\W*@piece\W*\d+[^\n]*(?![\s\S]*^\W*@piece)/im);
    if (ids[at]) live[ids[at]] = (from < 0 ? text : text.slice(from).replace(/^[^\n]*\n?/, "")).slice(-1500); };
  const show = setInterval(() => { live = Object.fromEntries(Object.entries(live).filter(([k]) => p.jobs.some((j) => j.id === k && j.state === "running"))); const now = Object.fromEntries(Object.entries(live).map(([k, v]) => [k, [p.jobs.find((j) => j.id === k)!.model || "", v]])), s = JSON.stringify(now); if (s !== sent) { sent = s; rpc("svc_maker_live", { ...id, p_live: now }).catch(() => {}); } }, 2000);
  // several modules on the same keys: each asks less often
  const pool: Pool = new Pool(call, [...keys.values()].flatMap(modelsOf), [...keys.values()].flatMap((k): Known[] => k.rest || []), SCALE * Math.max(1, t.busy), t.pick || {}); pool.until = at + SOFT;
  const d = p as Project & { planning?: { plan: Project["plan"]; problems: string[]; round: number; slow?: number } };
  try {
    if (!p.plan) {
      try { p.plan = (await makePlan(p, pool, off.signal, { chapters: t.chapters, slow: d.planning?.slow || 0, draft: d.planning, keep: (x) => { d.planning = { ...x, slow: d.planning?.slow }; } })).plan; delete d.planning; }
      catch (e) { if (e instanceof GenError && e.kind === "slow") { const slow = (d.planning?.slow || 0) + 1; d.planning = { plan: null, problems: [], round: 0, ...d.planning, slow }; if (slow > 3) throw new Error("This syllabus is too long. Give it only the pages for this chapter."); throw new Later(Date.now()); } throw e; }
      await save();
    }
    await run(p, pool, { parallel: 7, signal: off.signal, onChange: () => save() });
    if (off.signal.aborted) return;
    const good = p.jobs.filter((j) => j.kind === "lesson" && j.state === "done" && items(j.text).length).length;
    if (!good) { await save("failed", { p_note: "None of the lessons came out right. " + (p.jobs.find((j) => j.state === "failed")?.problems[0] || "") }); return; }
    await save("done", { p_out: assemble(p) });
  } catch (e) {
    p.jobs.forEach((j) => { if (j.state === "running") j.state = "todo"; });
    if (e instanceof Later) await save("later", { p_until: new Date(e.at).toISOString() });
    else if (e instanceof Paused) await save("day", { p_until: new Date(e.until).toISOString() });
    else if (e instanceof Halt) { if (e.message === "much") await save("failed", { p_note: "This one needed far more requests than it should. Try fewer chapters." }); }   // "stop": stopped by the person,
    else if (e instanceof GenError && e.kind === "missing") await save("key");
    else if (e instanceof GenError || e instanceof Say) await save("later", { p_until: new Date(Date.now() + 180000).toISOString(), p_note: "busy" });
    else if (!off.signal.aborted) await save("failed", { p_note: e instanceof Error ? e.message : "Something broke." });
  } finally { clearInterval(show); }
  console.log("maker", t.run, Math.round((Date.now() - at) / 1000) + "s", p.jobs.filter((j) => j.state === "done").length + "/" + p.jobs.length);
}
// the answer goes back straight away and the work carries on behind it
const behind = (w: Promise<unknown>) => { const safe = w.catch((e) => console.error("maker", String(e?.message || e).slice(0, 200))); (globalThis as J).EdgeRuntime?.waitUntil(safe); };

Deno.serve({ port: +env("PORT") || 8000 }, async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return send(405, { error: "POST only." });
  try {
    const auth = req.headers.get("authorization") || "", apikey = req.headers.get("apikey") || "", t = await req.text(); if (t.length > 5000) throw new Say("That's too much at once.", 413);
    const b = JSON.parse(t || "{}");
    if (b.do === "tick") { const j = await rpc("svc_maker_take", { p_tick: String(b.tick || "") }); if (j) behind(turn(j)); return send(200, { ok: !!j }); }
    if (b.do === "boards") { const j = await rpc("svc_board_take", { p_tick: String(b.tick || "") }); if (j.length) behind(walk(j, (x) => rpc("svc_board_save", x), Date.now() + 100000, +(env("MAKER_WALK") || 1500))); return send(200, { ok: j.length > 0 }); }   // the weekly look at the boards' websites
    const me = await rpc("maker_who", {}, auth, apikey);   // refuses anyone who isn't signed in
    if (b.do === "go") {   // only the owner's page can push a module along
      if (!/^[0-9a-f-]{36}$/.test(String(b.run)) || !await rpc("maker_watch", { p_run: b.run }, auth, apikey)) throw new Say("That module isn't yours.", 403);
      const j = await rpc("svc_maker_take", { p_run: b.run }); if (j) behind(turn(j)); return send(200, { ok: !!j }); }
    if (b.do === "find" || b.do === "get") {   // a syllabus and papers from any public website, for this one person. Nothing found is kept here
      const off = AbortSignal.timeout(b.do === "find" ? 45000 : 40000), w = (x: unknown) => String(x || "").replace(/\s+/g, " ").trim().slice(0, 100);
      try {
        if (b.do === "find") { if (!w(b.subject)) throw new Say("Say which subject first."); return send(200, await find(await rpc("svc_find_take", { p_by: me, p_file: false }), { board: w(b.board), subject: w(b.subject), cls: w(b.cls) }, off)); }
        await rpc("svc_find_take", { p_by: me, p_file: true }); const g = await getFile(String(b.url || ""), off);
        return new Response(g.body, { status: 200, headers: { ...CORS, "Access-Control-Expose-Headers": "x-name, x-from", "Content-Type": "application/pdf", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", "X-Name": encodeURIComponent(g.name), "X-From": encodeURIComponent(g.url.href) } });
      } catch (e) { if (e instanceof No) return send(422, { error: e.message, link: e.link }); if (off.aborted) return send(422, { error: "That took too long.", link: true }); throw e; }
    }
    if (b.do === "searchkey") { await rpc("admin_find", {}, auth, apikey); const k = String(b.key || "").trim(); if (!/^[\x21-\x7e]{12,200}$/.test(k)) throw new Say("That doesn't look like a key. Copy the whole key."); await rpc("svc_maker_try", { p_by: me, p_provider: "search" }); const r = await trySearch(k); if (!r || r >= 500) throw new Say("Tavily didn't answer. Try again in a minute.", 502); if (r !== 200) throw new Say(r === 401 || r === 403 ? "Tavily doesn't accept this key. Copy it again." : "This key's searches are used up."); await rpc("svc_find_key", { p_by: me, p_key: k }); return send(200, { ok: true }); }
    if (b.do === "key") {   // own: for that person's own modules. Else one of zeroBloat's, only from an admin
      const own = b.own === true; if (!own) await rpc("admin_maker", {}, auth, apikey);
      const key = String(b.key || "").trim(), provider = String(b.provider) as Provider, base = String(b.base || "").trim().replace(/\/+$/, ""), model = String(b.model || "").trim(), other = provider === "other";
      if (!["google", "anthropic", "openai", "groq", "other"].includes(provider)) throw new Say("Pick a company."); if (!/^[\x21-\x7e]{16,400}$/.test(key)) throw new Say("That doesn't look like a key. Copy the whole key.");
      if (other && own && !/^https:\/\/([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/|$)/.test(base) || /\.(internal|local|localhost|lan|home|arpa)(\/|$)/i.test(base)) throw new Say("The address has to be a public https:// one, such as https://openrouter.ai/api/v1.");
      if (other && !/^https:\/\/[a-zA-Z0-9.-]*[a-zA-Z][a-zA-Z0-9.-]*(:\d+)?(\/[a-zA-Z0-9._/-]*)?$/.test(base)) throw new Say("The address has to start with https://, such as https://openrouter.ai/api/v1."); if (other && !model) throw new Say("Say which model to use.");
      await rpc("svc_maker_try", { p_by: me, p_provider: provider });
      const r = await tryKey({ provider, key, base: other ? base : undefined });
      if (!r.status || r.status >= 500) throw new Say("That company didn't answer. Try again in a minute.", 502); if (!r.ok) throw new Say("That company doesn't accept this key. Copy it again.");
      const num = (x: unknown) => Math.max(0, Math.min(10000, +(x as number) || 0));
      await rpc("svc_maker_key", { p_by: me, p_provider: provider, p_key: key, p_base: other ? base : null, p_model: other ? model : null, p_in: num(b.in), p_out: num(b.out), p_month: b.month === null || b.month === "" || b.month === undefined ? null : num(b.month), p_rest: r.rest, p_own: own }); return send(200, { ok: true }); }
    return send(400, { error: "Unknown request." });
  } catch (e) {
    if (e instanceof Say) return send(e.status >= 400 && e.status < 600 ? e.status : 400, { error: e.message });
    console.error("maker", String((e as Error)?.message || e).slice(0, 200)); return send(500, { error: "Something broke on our side. Try again in a minute." });
  }
});
