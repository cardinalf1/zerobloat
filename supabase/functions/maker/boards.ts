// Reads a board's own website and keeps a list of its syllabuses and sample papers: name, year, class and link. It never downloads the files
// themselves. People open the links on the board's site and add what they want, because boards allow lists that link back (CISCE's robots.txt
// says "search=yes, use=reference") or don't allow copying at all. A site is only read when the admin ticked it, and only the parts its robots.txt leaves open.
const UA = "zeroBloat/2.26 (+https://zerobloat.cardinalsystems.org)", MAX = 3_000_000;
export type Page = { url: string; cls: string | null; year: number | null; kind: string | null; deep: number };
export type File = Page & { name: string; key: boolean };
type Got = { url: URL; status: number; text: string };

/** One page of one website, over https. Never another website, a number for an address or a name inside a network. */
export async function open(address: string, host: string, signal: AbortSignal, hops = 0): Promise<Got> {
  const u = new URL(address), test = Deno.env.get("MAKER_TEST_SITE")?.split(",")[0];   // the tests run their own little website
  if (u.host !== host || u.username || (test ? u.origin !== test : u.protocol !== "https:" || u.port || !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname) || /\.(internal|local|localhost|lan|home|arpa)$/i.test(u.hostname))) throw new Error("another website");
  const r = await fetch(u, { redirect: "manual", signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]), headers: { "User-Agent": UA, Accept: "text/html,text/plain;q=0.9" } });
  if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { await r.body?.cancel(); if (hops > 4) throw new Error("goes round in circles"); return open(new URL(r.headers.get("location")!, u).href, host, signal, hops + 1); }
  if (!r.ok || !/^text\/(html|plain)/i.test(r.headers.get("content-type") || "")) { await r.body?.cancel(); return { url: u, status: r.ok ? 415 : r.status, text: "" }; }
  const parts: Uint8Array[] = []; let size = 0; for await (const c of r.body!) { if ((size += c.length) > MAX) break; parts.push(c); }
  return { url: u, status: 200, text: await new Blob(parts as BlobPart[]).text() };
}

/** What robots.txt says to us. Lists need "search": a site that answers no to that is left alone. The longest rule wins, and Allow wins a tie. */
export function rules(text: string): { list: boolean; copy: boolean; may: (path: string) => boolean } {
  const groups: { who: string[]; rules: [boolean, string][]; signal: string }[] = []; let g: typeof groups[0] | null = null, names = false;
  for (const l of text.split(/\r?\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(l); if (!m) continue; const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === "user-agent") { if (!names) groups.push(g = { who: [], rules: [], signal: "" }); names = true; g!.who.push(v.toLowerCase()); continue; }
    if (k === "sitemap") continue; names = false; if (!g) continue;
    if (k === "content-signal") g.signal += "," + v.toLowerCase(); else if (v && (k === "allow" || k === "disallow")) g.rules.push([k === "allow", v]);
  }
  const own = groups.filter((x) => x.who.includes("zerobloat")), mine = own.length ? own : groups.filter((x) => x.who.includes("*")), R = mine.flatMap((x) => x.rules);
  const hit = (rule: string, path: string) => { const end = rule.endsWith("$"), bits = (end ? rule.slice(0, -1) : rule).split("*"); let at = 0;
    if (!path.startsWith(bits[0])) return false; at = bits[0].length;
    for (let i = 1; i < bits.length; i++) { if (end && i === bits.length - 1) return path.length - bits[i].length >= at && path.endsWith(bits[i]); const n = path.indexOf(bits[i], at); if (n < 0) return false; at = n + bits[i].length; }
    return !end || at === path.length; };
  // copy: "ai-input=no", or a "use" that stops at quoting and linking back, means the files stay where they are
  return { copy: !mine.some((x) => /(^|,)\s*(ai-input\s*=\s*no|use\s*=\s*(immediate|reference))\b/.test(x.signal)), list: !mine.some((x) => /(^|,)\s*search\s*=\s*no\b/.test(x.signal)), may: (path) => { let best: [boolean, string] | null = null; for (const r of R) if (hit(r[1], path) && (!best || r[1].length > best[1].length || (r[1].length === best[1].length && r[0]))) best = r; return !best || best[0]; } };
}

const plain = (h: string) => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&#0?39;|&rsquo;|&#8217;/g, "'").replace(/&#8211;|&ndash;/g, "-").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const ROMAN: Record<string, string> = { "9": "IX", "10": "X", "11": "XI", "12": "XII" };
/** The class, exam year and kind that an address or a heading gives away. Folders such as /2025/04/ are upload dates, not exam years. */
export function facts(t: string): { cls: string | null; year: number | null; kind: string | null } {
  const low = decode(t).toLowerCase().replace(/\/(19|20)\d\d\/\d\d\//g, "/").replace(/[_+/-]/g, " "), c = /\bclass ?(xii|xi|ix|x|12|11|10|9)\b/.exec(low), y = [...low.matchAll(/(?<!\d)(20[0-4]\d)(?: (\d\d)(?!\d))?/g)].pop();
  return { cls: c ? (ROMAN[c[1]] || c[1].toUpperCase()) : null, year: y ? (y[2] && +y[2] === (+y[1] + 1) % 100 ? +y[1] + 1 : +y[1]) : null,
    kind: /marking scheme|answer key|\bms\b/.test(low) ? "scheme" : /specimen|sample|\bsqp\b|practice (test|paper)/.test(low) ? "sample" : /syllab|curricul|scope/.test(low) ? "syllabus" : /question paper|past paper|previous year|exam questions/.test(low) ? "paper" : null };
}
const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
/** "13.-ISC-Economics-1.pdf" reads as "ISC Economics". Link texts are often just "Download". */
export function nameOf(url: URL, text: string) {
  const file = decode(url.pathname.split("/").pop() || "").replace(/\.pdf$/i, "").replace(/[_+-]+/g, " ").replace(/^\s*\d{1,2}\s*[.)]\s*/, "").replace(/\s+\d$/, "").trim();
  return (/^(download|click here|view|pdf|open|here|read more|english|hindi)?$/i.test(text) || text.length < 3 ? file : text).slice(0, 120) || "File";
}
/** A page's PDFs, and the other pages of the same website that look like they hold more. skip: words that mean another exam's page. */
export function read(html: string, base: URL, at: Page, skip: string[]): { files: File[]; pages: Page[] } {
  const files = new Map<string, File>(), pages = new Map<string, Page>(), not = skip.length ? new RegExp(`(^|[^a-z])(${skip.map((x) => x.replace(/[^a-z0-9 ]/gi, "")).filter(Boolean).join("|")})([^a-z]|$)`, "i") : null, here = facts(base.pathname);
  for (const m of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]{0,2000}?)<\/a>/gi)) {
    let u: URL; try { u = new URL((m[1] ?? m[2]).replace(/&amp;/g, "&").trim(), base); } catch { continue; } u.hash = ""; const text = plain(m[3]), all = u.pathname + " " + text;
    if (!/^https?:$/.test(u.protocol) || u.href.length > 500 || not?.test(decode(all).replace(/[_+-]/g, " "))) continue;
    if (/\.pdf$/i.test(u.pathname)) {
      if (u.host !== base.host && !u.host.endsWith("." + base.host.replace(/^www\./, ""))) continue; const f = facts(all), name = nameOf(u, text), kind = f.kind === "scheme" ? "scheme" : here.kind || at.kind || f.kind; if (!kind || /notification|circular|vacanc|tender|recruit|\bpost of\b/i.test(text)) continue;   // a notice, not a paper
      files.set(u.href, { url: u.href, name, kind, cls: f.cls || here.cls || at.cls, year: here.year || at.year || f.year, deep: at.deep, key: /\bak\b|with answers|answer key/i.test(all.replace(/[_+-]/g, " ")) });
    } else if (at.deep < 2 && u.origin === base.origin && u.pathname !== base.pathname && !/\.(zip|docx?|xlsx?|jpe?g|png|mp4|rar|aspx?)$/i.test(u.pathname)) { const f = facts(all); if (f.kind) { u.search = ""; pages.set(u.href, { url: u.href, ...f, deep: at.deep + 1 }); } }
  }
  return { files: [...files.values()].slice(0, 400), pages: [...pages.values()].slice(0, 80) };
}

type Job = { site: string; skip: string[]; pages: Page[] };
/** Reads the pages the database says are due, one website after another, a page every second and a half. */
// deno-lint-ignore no-explicit-any
export async function walk(jobs: Job[], save: (x: any) => Promise<unknown>, until: number, wait = 1500) {
  for (const j of jobs) {
    const books = new Map<string, ReturnType<typeof rules> | null>();
    for (const at of j.pages) {
      if (Date.now() > until) return; const off = AbortSignal.timeout(Math.max(1000, until - Date.now() + 15000)), u = new URL(at.url); let status = 0, got: ReturnType<typeof read> = { files: [], pages: [] };
      try {
        if (!books.has(u.origin)) { const r = await open(u.origin + "/robots.txt", u.host, off).catch(() => null); books.set(u.origin, !r || r.status >= 500 ? null : rules(r.status === 200 ? r.text : "")); }
        const book = books.get(u.origin); if (!book) status = 503; else if (!book.list || !book.may(u.pathname + u.search)) status = 999;   // 999: the site asks not to
        else { const p = await open(at.url, u.host, off); status = p.status; if (status === 200) got = read(p.text, p.url, at, j.skip); }
      } catch { status = status || 1; }
      await save({ p_site: j.site, p_url: at.url, p_status: status, p_files: got.files, p_pages: got.pages }); await new Promise((z) => setTimeout(z, wait));
    }
  }
}
