# Can zeroBloat run on GitHub Pages and Supabase?

Short answer: yes for accounts, synced progress and analytics, and a small module marketplace. No for the offline Wikipedia (ZIM) files. Keep the single offline file as the main product and add accounts as an optional sync layer on top.

Written against the Supabase free plan, the project already made for this (`zerobloat`, Mumbai region, no tables yet). Nothing here has been created; the schema below is a proposal.

## What fits where

| Piece | Where it should live | Fits the free plan? |
|---|---|---|
| The app itself (HTML, CSS, JS, fonts) | GitHub Pages | Yes. About 1.5 MB without the dictionary and the Wikipedia engine. |
| WordNet dictionary (5.6 MB) | GitHub Pages, as its own file, cached by a service worker | Yes. Pages allows 100 MB per file and 1 GB per site. |
| libzim engine (2.2 MB wasm) | GitHub Pages, loaded only when someone opens a ZIM | Yes. |
| Accounts | Supabase Auth | Yes. The free plan covers 50,000 monthly active users. |
| Progress and analytics | Supabase Postgres | Yes, for a long time (sizes below). |
| Module files | Supabase Storage, gzipped | Yes for hundreds of modules. Downloads are what runs out (below). |
| Marketplace listings, ratings, reports | Supabase Postgres | Yes. |
| Wikipedia ZIM files | Not Supabase. The user's own device, as now | No. Details below. |

## The numbers that matter

The ISC XII Economics module is 399 KB, or 86 KB gzipped. One answered question is roughly 300 bytes in Postgres once you count indexes.

- **Database, 500 MB.** That is about 1.5 million answered questions. A keen student answers maybe 3,000 a year, so roughly 500 heavy users for a full year before you touch the limit. Reading marks and mug ratings are small next to that.
- **Storage, 1 GB.** About 10,000 gzipped modules the size of Economics. Not the first thing to break.
- **Egress, 5 GB a month.** This breaks first. 5 GB is about 58,000 downloads of an 86 KB module a month, which sounds like a lot until a popular module gets re-downloaded on every device and every version bump. If you ever serve the app shell or the dictionary from Supabase instead of Pages, it is gone in about 900 downloads of the dictionary. Keep every static file on GitHub Pages.
- **Inactivity.** Free projects pause after a week with no requests. Fine for a beta, bad for a real product. If people rely on it, that is the moment to pay for Pro (USD 25 a month) or move module files to Cloudflare R2, which has no download fees.

## Why the ZIM files can't go on Supabase

Full English Wikipedia is tens of gigabytes even without pictures, and the smaller Kiwix subsets are still hundreds of megabytes. The free plan allows 1 GB of storage in total and 50 MB per file, and one person reading a few articles from a hosted copy would use a real share of the 5 GB monthly download limit.

What does work: zim.js already reads a ZIM in small slices, so pointing it at a URL with HTTP range requests is a small change. If you want an online Wikipedia, host one small ZIM on Cloudflare R2 (10 GB free, no download fees) and read it by range. Otherwise keep the current flow, where students download a ZIM once and pick it from their own disk.

## What I would push back on

- **Don't give up the single offline file.** It is the thing that makes zeroBloat different: no account, works on a school laptop with no internet, a module is one shareable file. Make sync optional, keep IndexedDB as the source of truth, and keep shipping the one-file build.
- **Students under 18.** Your users are mostly school students. India's DPDP Act treats anyone under 18 as a child and expects verifiable consent from a parent before you process their personal data. A login with progress tracking is personal data. Check what that means for you before you open sign-ups; the offline version avoids the question entirely.
- **The marketplace is a moderation job.** AI-written modules will contain mistakes, and some will paste copyrighted textbook text or question papers that boards don't allow to be redistributed. You need a report button, a way to unlist, and probably a "reviewed" badge before anything shows up for everyone.
- **Module interactives run scripts.** They already sit in a sandboxed iframe with no access to the page, which is the right call. Once there are logins, keep it that way and add a content security policy, because a shared module could still show a fake sign-in form inside its frame.

## How sync would work

1. The app keeps working exactly as now with no account.
2. "Sign in to sync" uses Supabase Auth (email link or Google).
3. Progress syncs as append-only rows. Attempts already have ids and timestamps, and `mergeProgress()` already merges two devices without losing anything, so the server copy merges the same way.
4. A backup file still works and still merges. The server is just another backup that updates itself.
5. Modules a user makes stay private unless they publish them.

## Proposed schema (not created)

```sql
-- people
create table profiles (id uuid primary key references auth.users on delete cascade,
  name text, board text, class text, created_at timestamptz default now());

-- modules: the JSON lives in Storage, Postgres keeps the facts
create table modules (id text primary key,               -- the module's own id, e.g. isc-xii-economics
  owner uuid references profiles on delete set null,
  board text not null, class text not null, subject text not null, title text not null,
  version text not null, storage_path text not null, bytes int,
  visibility text not null default 'private' check (visibility in ('private','unlisted','public')),
  reviewed boolean not null default false, updated_at timestamptz default now());

-- what each person has in their library
create table library (user_id uuid references profiles on delete cascade,
  module_id text references modules on delete cascade, added_at timestamptz default now(),
  primary key (user_id, module_id));

-- progress, append-only, one row per answer (mirrors P.attempts)
create table attempts (id text primary key, user_id uuid not null references profiles on delete cascade,
  mid text not null, cid text not null, qid text not null,
  score real not null, hesitant boolean, time_ms int, ts timestamptz not null);
create index on attempts (user_id, ts);

-- reading marks and mug ratings (mirror P.read and P.mug)
create table reads (user_id uuid references profiles on delete cascade, key text, ts timestamptz,
  primary key (user_id, key));
create table mug (user_id uuid references profiles on delete cascade, key text, k smallint, n int, last timestamptz,
  primary key (user_id, key));

-- marketplace
create table ratings (user_id uuid references profiles on delete cascade, module_id text references modules on delete cascade,
  stars smallint check (stars between 1 and 5), primary key (user_id, module_id));
create table reports (id bigint generated always as identity primary key,
  module_id text references modules on delete cascade, user_id uuid references profiles, reason text,
  created_at timestamptz default now());
```

Every table gets row level security: people read and write only their own rows, anyone signed in can read `public` modules, and only the owner can change a module.

## Build changes this would need

- `build.py --web`: write `index.html` plus separate `dict.bin`, `libzim.wasm` and a service worker, instead of one 11 MB file. Keep the current one-file build as it is.
- A `sync.js` with sign-in, push and pull, using the Supabase JS client from a pinned CDN URL with an integrity hash.
- A "Browse modules" page that lists public modules from Postgres and downloads the gzipped JSON from Storage.

## Verdict

Doable, and the free plan carries a beta of a few hundred students comfortably. Downloads (egress) run out first, so keep static files on GitHub Pages and consider R2 for module files. Wikipedia stays on the device. Sort out parental consent for under-18 users and moderation before you open the marketplace to everyone.
