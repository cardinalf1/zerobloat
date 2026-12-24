// zeroBloat accounts: sign up with a username and password, no email needed.
// Runs with the service role, so it only does the few things below and never returns more than the caller already proved.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const send = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const no = (status: number, error: string) => send(status, { error });
// .invalid is reserved and can never receive mail, so nobody can be sent a password reset for these addresses
const mail = (u: string) => `${u}@users.zerobloat.invalid`;
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // 32 letters, no 0/O or 1/I
const newCode = () => [...crypto.getRandomValues(new Uint8Array(20))].map((b) => ABC[b & 31]).join("").replace(/(.{5})(?=.)/g, "$1-");
const codeHash = (c: string) => sha("zb-recovery:" + c.toUpperCase().replace(/[^0-9A-Z]/g, ""));
const okPass = (p: unknown): p is string => typeof p === "string" && p.length >= 8 && p.length <= 72;

// for the admin's 30-day log. Never pass a password, a code or a token here; a log that fails must not fail the request.
const note = async (kind: string, more: { p_user?: string; p_username?: string; p_detail?: Record<string, unknown> } = {}) => { const { error } = await db.rpc("svc_log", { p_kind: kind, ...more }); if (error) console.error("log", error.message); };

async function rate(req: Request, what: string, ipMax: number, allMax: number) {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "none";
  const { data, error } = await db.rpc("svc_rate", { p_what: what, p_ip: await sha("zb-ip:" + ip), p_ip_max: ipMax, p_all_max: allMax });
  if (error) throw error;
  if (data !== true) await note("account.too_many_tries", { p_detail: { doing: what } });
  return data === true;
}
async function caller(req: Request) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!t) return null;
  const { data, error } = await db.auth.getUser(t);
  return error ? null : data.user;
}

async function signup(req: Request, b: Record<string, unknown>) {
  const username = String(b.username || "").trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return no(400, "Usernames are 3 to 20 letters, numbers or underscores.");
  if (!okPass(b.password)) return no(400, "Passwords need 8 to 72 characters.");
  // a whole class can share one address, so the per-address limit is loose
  if (!await rate(req, "signup", 60, 500)) return no(429, "Too many new accounts right now. Try again in an hour.");
  const free = await db.rpc("svc_free_name", { p_username: username, p_email: mail(username) });
  if (free.error) throw free.error;
  if (!free.data) { await note("account.signup_refused", { p_detail: { why: "username taken" } }); return no(409, "That username is taken."); }
  const made = await db.auth.admin.createUser({ email: mail(username), password: b.password, email_confirm: true });
  if (made.error) {
    if (made.error.code === "email_exists") return no(409, "That username is taken.");
    if (made.error.code === "weak_password") await note("account.signup_refused", { p_detail: { why: "weak password" } });
    if (made.error.code === "weak_password") return no(400, "That password is too easy to guess. Try a longer one.");
    throw made.error;
  }
  const code = newCode();
  const p = await db.rpc("svc_new_profile", { p_id: made.data.user.id, p_username: username, p_code_hash: await codeHash(code) });
  if (p.error) { await db.auth.admin.deleteUser(made.data.user.id); return no(409, "That username is taken."); }
  return send(200, { username, code });
}
// someone who came in with Google has no username yet
async function pickName(req: Request, b: Record<string, unknown>) {
  const u = await caller(req); if (!u) return no(401, "Sign in first.");
  const username = String(b.username || "").trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return no(400, "Usernames are 3 to 20 letters, numbers or underscores.");
  if (!await rate(req, "name", 60, 1000)) return no(429, "Too many tries. Wait an hour.");
  const { error } = await db.rpc("svc_new_profile", { p_id: u.id, p_username: username, p_code_hash: await codeHash(newCode()) });
  if (error) return no(409, "That username is taken.");
  return send(200, { username });
}
async function recover(req: Request, b: Record<string, unknown>) {
  if (!okPass(b.password)) return no(400, "Passwords need 8 to 72 characters.");
  if (!await rate(req, "recover", 20, 500)) return no(429, "Too many tries. Wait an hour.");
  const code = newCode();
  const { data: id, error } = await db.rpc("svc_use_code", { p_username: String(b.username || "").trim().toLowerCase(), p_code_hash: await codeHash(String(b.code || "")), p_new_hash: await codeHash(code) });
  if (error) throw error;
  if (!id) await note("account.recovery_failed", { p_username: String(b.username || "").trim() });
  if (!id) return no(403, "That username and recovery code don't match.");
  const up = await db.auth.admin.updateUserById(id, { password: b.password });
  if (up.error) {
    await db.rpc("svc_set_code", { p_id: id, p_code_hash: await codeHash(String(b.code)) }); // give the old code back
    return no(400, "That password wasn't accepted. Try a longer one.");
  }
  await note("account.recovered", { p_user: id });
  return send(200, { code });
}
async function freshCode(req: Request) {
  const u = await caller(req); if (!u) return no(401, "Sign in first.");
  const code = newCode();
  const { error } = await db.rpc("svc_set_code", { p_id: u.id, p_code_hash: await codeHash(code) }); if (error) throw error;
  await note("account.new_recovery_code", { p_user: u.id });
  return send(200, { code });
}
async function remove(req: Request) {
  const u = await caller(req); if (!u) return no(401, "Sign in first.");
  await wipe(u.id);
  return send(200, { ok: true });
}
// files first (list() shows one folder at a time; a folder has no id), then the user, which takes every row with it
async function files(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0;; offset += 100) {
    const { data, error } = await db.storage.from("modules").list(dir, { limit: 100, offset }); if (error) throw error;
    for (const f of data) out.push(...(f.id ? [`${dir}/${f.name}`] : await files(`${dir}/${f.name}`)));
    if (data.length < 100) return out;
  }
}
async function wipe(id: string) {
  const all = await files(id);
  for (let i = 0; i < all.length; i += 100) { const r = await db.storage.from("modules").remove(all.slice(i, i + 100)); if (r.error) throw r.error; }
  const { error } = await db.auth.admin.deleteUser(id); if (error) throw error;
}
// the console's two jobs that need more than SQL. The database decides who is an admin, and refuses other admins as targets.
async function admin(req: Request, b: Record<string, unknown>) {
  const u = await caller(req); if (!u) return no(401, "Sign in first.");
  const id = String(b.user || ""); if (!/^[0-9a-f-]{36}$/.test(id)) return no(400, "Who?");
  const { data: name, error } = await db.rpc("svc_admin_target", { p_admin: u.id, p_user: id }); if (error) throw error;
  if (!name) return no(403, "You can't do that to this account.");
  if (b.what === "reset") {
    const code = newCode(), r = await db.rpc("svc_reset_code", { p_user: id, p_code_hash: await codeHash(code) }); if (r.error) throw r.error;
    await note("admin.made_reset_code", { p_user: u.id, p_detail: { person: name } });
    return send(200, { code });
  }
  if (b.what === "delete") {
    await wipe(id); await note("admin.deleted_person", { p_user: u.id, p_detail: { person: name } });
    return send(200, { ok: true });
  }
  return no(400, "Unknown request.");
}
// lessons everyone gets, kept once. Only ever copies these fixed files from the public repository, and only when they changed.
const SHARED = ["https://raw.githubusercontent.com/cardinalf1/zerobloat/main/modules/sat-digital.zbmod.json"];
async function seed(req: Request) {
  if (!await rate(req, "seed", 20, 200)) return no(429, "Too many tries. Wait an hour.");
  const done = [];
  for (const url of SHARED) {
    const res = await fetch(url); if (!res.ok) throw new Error("lessons: " + res.status);
    const text = await res.text(), m = JSON.parse(text), hash = (await sha(text)).slice(0, 40);
    if (!m.id || !Array.isArray(m.chapters)) throw new Error("lessons: not a module");
    const old = await db.from("shared_modules").select("hash,file").eq("mid", m.id).maybeSingle(); if (old.error) throw old.error;
    if (old.data?.hash !== hash) {
      const gz = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer(), file = `shared/${m.id}-${hash}.gz`;
      const up = await db.storage.from("modules").upload(file, gz, { contentType: "application/gzip", upsert: true }); if (up.error) throw up.error;
      const row = await db.from("shared_modules").upsert({ mid: m.id, title: m.title || m.id, version: String(m.version || ""), hash, file, bytes: gz.byteLength, updated_at: new Date().toISOString() }); if (row.error) throw row.error;
      if (old.data) await db.storage.from("modules").remove([old.data.file]);
      await note("admin.shared_lessons_updated", { p_detail: { title: m.title || m.id, version: String(m.version || "") } });
    }
    done.push({ mid: m.id, version: m.version, changed: old.data?.hash !== hash });
  }
  return send(200, { done });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return no(405, "POST only.");
  let doing = "";
  try {
    const b = await req.json().catch(() => ({}));
    doing = ["signup", "name", "recover", "code", "delete", "admin", "seed"].includes(b && b.do) ? b.do : "";
    switch (doing) {
      case "signup": return await signup(req, b);
      case "name": return await pickName(req, b);
      case "recover": return await recover(req, b);
      case "code": return await freshCode(req);
      case "delete": return await remove(req);
      case "admin": return await admin(req, b);
      case "seed": return await seed(req);
    }
    return no(400, "Unknown request.");
  } catch (e) { console.error(e); await note("error.server", { p_detail: { doing, message: String((e as Error)?.message || e) } }).catch(() => {}); return no(500, "Something broke on our side. Try again in a minute."); }
});
