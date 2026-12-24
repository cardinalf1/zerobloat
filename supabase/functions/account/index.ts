// zeroBloat accounts: sign up with a username and password, no email needed.
// Runs with the service role, so it only does the five things below and never returns more than the caller already proved.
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

async function rate(req: Request, what: string, ipMax: number, allMax: number) {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "none";
  const { data, error } = await db.rpc("svc_rate", { p_what: what, p_ip: await sha("zb-ip:" + ip), p_ip_max: ipMax, p_all_max: allMax });
  if (error) throw error;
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
  if (!free.data) return no(409, "That username is taken.");
  const made = await db.auth.admin.createUser({ email: mail(username), password: b.password, email_confirm: true });
  if (made.error) {
    if (made.error.code === "email_exists") return no(409, "That username is taken.");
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
  if (!id) return no(403, "That username and recovery code don't match.");
  const up = await db.auth.admin.updateUserById(id, { password: b.password });
  if (up.error) {
    await db.rpc("svc_set_code", { p_id: id, p_code_hash: await codeHash(String(b.code)) }); // give the old code back
    return no(400, "That password wasn't accepted. Try a longer one.");
  }
  return send(200, { code });
}
async function freshCode(req: Request) {
  const u = await caller(req); if (!u) return no(401, "Sign in first.");
  const code = newCode();
  const { error } = await db.rpc("svc_set_code", { p_id: u.id, p_code_hash: await codeHash(code) }); if (error) throw error;
  return send(200, { code });
}
async function remove(req: Request) {
  const u = await caller(req); if (!u) return no(401, "Sign in first.");
  for (let k = 0; k < 10; k++) {
    const { data, error } = await db.storage.from("modules").list(u.id, { limit: 100 }); if (error) throw error;
    if (!data.length) break;
    const r = await db.storage.from("modules").remove(data.map((f) => `${u.id}/${f.name}`)); if (r.error) throw r.error;
  }
  const { error } = await db.auth.admin.deleteUser(u.id); if (error) throw error; // everything else goes with it
  return send(200, { ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return no(405, "POST only.");
  try {
    const b = await req.json().catch(() => ({}));
    switch (b && b.do) {
      case "signup": return await signup(req, b);
      case "name": return await pickName(req, b);
      case "recover": return await recover(req, b);
      case "code": return await freshCode(req);
      case "delete": return await remove(req);
    }
    return no(400, "Unknown request.");
  } catch (e) { console.error(e); return no(500, "Something broke on our side. Try again in a minute."); }
});
