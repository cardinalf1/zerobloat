// Looks for a syllabus and sample papers on any public website, with Tavily's search (its results may be opened, unlike Google's). Nothing from a search is kept.
// getFile fetches one PDF for one person. It only goes to public https addresses, looks again after every redirect, does what robots.txt says, and
// leaves the file to its website when that site allows linking but not copying. Whether a file is real is decided afterwards, by realcheck.js.
import { rules } from "./boards.ts";
import { className, hostOf, subjectWords } from "./realcheck.js";
const UA = "zeroBloat/2.26 (+https://zerobloat.cardinalsystems.org)", MAXPDF = 10_000_000, MAXPAGE = 3_000_000, test = () => Deno.env.get("MAKER_TEST_SITE") || "";
export class No extends Error { constructor(message: string, public link = false) { super(message); } }   // safe to show. link: the person can open it themselves
// need an account or money, are other people's private uploads, or forbid copying in their terms (College Board's site terms, section 8, read 2026-12-31)
const LEAVE = /(^|\.)(scribd\.com|studocu\.com|coursehero\.com|chegg\.com|slideshare\.net|academia\.edu|facebook\.com|instagram\.com|t\.me|telegram\.(me|org)|youtube\.com|youtu\.be|pinterest\.\w+|quora\.com|reddit\.com|drive\.google\.com|docs\.google\.com|dropbox\.com|mega\.nz|mediafire\.com|amazon\.\w+|flipkart\.com|libgen\.\w+|z-?lib\w*\.\w+|annas-archive\.\w+)$/i, LINKONLY = /(^|\.)collegeboard\.org$/i;

/** Only ordinary addresses on the public internet. */
export function isPublic(ip: string): boolean {
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip); if (v4) { const [a, b, c] = v4.slice(1).map(Number); return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113)); }
  return /^[23][0-9a-f]{3}:/i.test(ip) && !/^(2002:|2001:(0{0,4}:|:|0?db8:))/i.test(ip);
}
async function where(host: string, signal: AbortSignal): Promise<string[]> {
  const ask = async (t: "A" | "AAAA") => { try { return await Deno.resolveDns(host, t); } catch (e) { if (e instanceof Deno.errors.NotFound) return []; const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${t}`, { headers: { accept: "application/dns-json" }, signal }), j = await r.json(); return (j.Answer || []).filter((x: { type: number }) => x.type === (t === "A" ? 1 : 28)).map((x: { data: string }) => x.data); } };
  return (await Promise.all([ask("A"), ask("AAAA")])).flat();
}
async function safe(address: string, signal: AbortSignal): Promise<URL> {
  let u: URL; try { u = new URL(address); } catch { throw new No("That isn't a web address."); }
  if (test().split(",").includes(u.origin)) return u; if (u.protocol === "http:") u.protocol = "https:";   // https also means nobody can pose as an address inside a network, since it would need that site's certificate
  if (u.protocol !== "https:" || u.username || u.password || u.port || !/^([a-z0-9-]+\.)+[a-z][a-z0-9-]*[a-z0-9]$/i.test(u.hostname) || /\.(internal|local|localhost|lan|home|arpa)$/i.test(u.hostname) || address.length > 1000) throw new No("Only ordinary web addresses work here."); if (LEAVE.test(u.hostname)) throw new No("That website needs an account or doesn't allow this.", true);
  const ips = await where(u.hostname, signal); if (!ips.length || !ips.every(isPublic)) throw new No("That address isn't a public website."); return u;
}
type Got = { url: URL; type: string; name: string; body: Uint8Array<ArrayBuffer> };
async function open(address: string, signal: AbortSignal, max: number, may: ((u: URL) => Promise<void>) | null, hops = 0): Promise<Got> {
  const u = await safe(address, signal); if (may) await may(u);
  const r = await fetch(u, { redirect: "manual", signal, headers: { "User-Agent": UA, Accept: "application/pdf,text/html;q=0.9,text/plain;q=0.8" } }).catch(() => { throw new No("That website didn't answer.", true); });
  if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { await r.body?.cancel(); if (hops > 4) throw new No("That address keeps sending us somewhere else.", true); return open(new URL(r.headers.get("location")!, u).href, signal, max, may, hops + 1); }
  if (!r.ok) { await r.body?.cancel(); throw Object.assign(new No(r.status === 404 ? "There's nothing at that address any more." : "That website doesn't let zeroBloat in.", r.status !== 404), { status: r.status }); }
  if (+(r.headers.get("content-length") || 0) > max) { await r.body?.cancel(); throw new No("That file is too big.", true); }
  const parts: Uint8Array[] = []; let size = 0; for await (const c of r.body!) { if ((size += c.length) > max) throw new No("That file is too big.", true); parts.push(c); }
  const body = new Uint8Array(size); let at = 0; for (const p of parts) { body.set(p, at); at += p.length; }
  const given = /filename\*?="?(?:UTF-8'')?([^";]+)/i.exec(r.headers.get("content-disposition") || "")?.[1], last = given || u.pathname.split("/").pop() || "file"; let name = last; try { name = decodeURIComponent(last); } catch { /* as it came */ }
  return { url: u, type: (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase(), name: name.replace(/[^\p{L}\p{N} ._()-]/gu, " ").replace(/(\.pdf)?$/i, ".pdf").trim().slice(0, 120), body };
}
/** The website's robots.txt, read once for each request to us. copy: may its files be taken for an AI to read. */
export function manners(signal: AbortSignal) {
  const books = new Map<string, Promise<ReturnType<typeof rules>>>();
  const book = (u: URL) => { if (!books.has(u.origin)) books.set(u.origin, open(u.origin + "/robots.txt", signal, 500_000, null).then((x) => rules(new TextDecoder().decode(x.body))).catch((e) => { if (e.status >= 400 && e.status < 500) return rules(""); throw new No("That website didn't answer.", true); })); return books.get(u.origin)!; };
  return { page: async (u: URL) => { if (!(await book(u)).may(u.pathname + u.search)) throw new No("That website asks programs to stay away from this page.", true); }, file: async (u: URL) => { const b = await book(u); if (!b.may(u.pathname + u.search) || !b.copy || LINKONLY.test(u.hostname)) throw new No("That website allows links to this file but no copies.", true); } };
}
export async function getFile(address: string, signal: AbortSignal): Promise<Got> {
  const g = await open(address, signal, MAXPDF, manners(signal).file); if (!new TextDecoder("latin1").decode(g.body.subarray(0, 1024)).includes("%PDF-")) throw new No("That isn't a PDF.", true); return g;
}

export type Found = { url: string; name: string; from: string; host: string };
const plain = (h: string) => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&#0?39;|&rsquo;|&#8217;/g, "'").replace(/&#8211;|&ndash;/g, "-").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
/** PDFs that a search or a page points to, best first. They are only candidates: nobody has looked inside yet. */
export async function find(key: string, w: { board: string; subject: string; cls: string }, signal: AbortSignal, base = Deno.env.get("MAKER_BASE_SEARCH") || "https://api.tavily.com"): Promise<{ files: Found[]; pages: { url: string; name: string }[] }> {
  const q = [w.board, w.subject, w.cls && (/^\w{1,4}$/.test(w.cls) ? "class " + w.cls : w.cls)].filter(Boolean).join(" ").slice(0, 200), ask = async (more: string) => {
    const r = await fetch(base + "/search", { method: "POST", signal, headers: { "content-type": "application/json", authorization: "Bearer " + key }, body: JSON.stringify({ query: `${q} ${more}`, max_results: 20, search_depth: "basic", safe_search: true }) }).catch(() => null);
    if (!r || !r.ok) { await r?.body?.cancel(); throw new No(r?.status === 401 ? "The search key doesn't work any more. Tell the admin." : r && [429, 432, 433].includes(r.status) ? "The searches for now are used up. Try again later, or look for the files yourself." : "The search didn't answer. Try again in a minute."); }
    return ((await r.json()).results || []) as { url: string; title: string }[]; };
  const R = await Promise.all(["official syllabus pdf", "sample paper with marking scheme pdf", "previous year question paper pdf"].map(ask)), W = subjectWords(w.subject), c = className(w.cls), files = new Map<string, Found & { score: number }>(), pages: { url: string; name: string; score: number }[] = [];
  const add = (url: string, name: string, from: string, bonus: number) => {
    let u: URL; try { u = new URL(url, from || undefined); } catch { return; } u.hash = ""; if (!/^https?:$/.test(u.protocol) || LEAVE.test(u.hostname) || files.has(u.href) || u.href.length > 1000) return;
    let path = u.pathname; try { path = decodeURIComponent(path); } catch { /* as it is */ } const t = " " + `${path.split("/").pop()} ${name} ${bonus ? "" : from}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ") + " ", hit = W.filter((x) => t.includes(" " + x)).length; if (W.length && !hit) return;
    const other = /\bclass ?(xii|xi|ix|x|12|11|10|9)\b/.exec(t), wrong = other && /^(IX|X|XI|XII)$/.test(c) && className(other[1]) !== c; if (wrong) return; const y = Math.max(0, ...[...t.matchAll(/\b(20[0-4]\d)\b/g)].map((m) => +m[1]));
    files.set(u.href, { url: u.href, name: (/^(download|click here|view|pdf|here|open)?$/i.test(name) ? path.split("/").pop()! : name).slice(0, 120), from: from || u.href, host: hostOf(u.href), score: bonus + hit * 3 + (/syllab|curricul/.test(t) ? 3 : 0) + (/sample|specimen|sqp|paper|marking|answer/.test(t) ? 2 : 0) + (y ? Math.max(0, y - 2015) / 4 : 0) }); };
  R.forEach((list) => list.forEach((x, i) => { if (/\.pdf($|[?#])/i.test(x.url)) add(x.url, x.title || "", "", 6 - i / 5); else if (!pages.some((p) => p.url === x.url) && !LEAVE.test(hostOf(x.url))) pages.push({ url: x.url, name: String(x.title || hostOf(x.url)).slice(0, 120), score: 20 - i }); }));
  // pages often list the papers. A few, each from another website, all at once
  const seen = new Set<string>(), few = pages.sort((a, b) => b.score - a.score).filter((p) => { const h = hostOf(p.url); return !seen.has(h) && seen.add(h); }).slice(0, 8), polite = manners(signal);
  await Promise.allSettled(few.map(async (p) => { const g = await open(p.url, AbortSignal.any([signal, AbortSignal.timeout(12000)]), MAXPAGE, polite.page); if (!/html/.test(g.type)) return; const html = new TextDecoder().decode(g.body); let n = 0; for (const m of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*\.pdf[^"]*)"|'([^']*\.pdf[^']*)')[^>]*>([\s\S]{0,1500}?)<\/a>/gi)) { if (++n > 300) break; add((m[1] ?? m[2]).replace(/&amp;/g, "&").trim(), plain(m[3]), g.url.href, 0); } }));
  // no more than six from one website, so that there's another to compare with
  const count: Record<string, number> = {}; return { files: [...files.values()].sort((a, b) => b.score - a.score).filter((f) => (count[f.host] = (count[f.host] || 0) + 1) <= 6).slice(0, 24).map(({ score: _, ...f }) => f), pages: few.map(({ url, name }) => ({ url, name })) };
}
export async function trySearch(key: string, base = Deno.env.get("MAKER_BASE_SEARCH") || "https://api.tavily.com") { const r = await fetch(base + "/search", { method: "POST", signal: AbortSignal.timeout(15000), headers: { "content-type": "application/json", authorization: "Bearer " + key }, body: JSON.stringify({ query: "ISC syllabus", max_results: 1 }) }).catch(() => null); await r?.body?.cancel(); return r?.status || 0; }
