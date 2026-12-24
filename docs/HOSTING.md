# The website, accounts and marketplace

zeroBloat is still one offline file that needs no account. The website is the same app, except that it asks people to sign in first and gets its lessons and modules from the server.

| Piece | Where it lives |
|---|---|
| The app | GitHub Pages, built by `.github/workflows/pages.yml` on every push to `main` |
| Accounts, synced progress, module listings | Supabase Postgres (`supabase/migrations`) |
| Shared SAT lessons, module files and question banks, gzipped | Supabase Storage, bucket `modules` (private) |
| Activity log, admins, full SAT access | Supabase Postgres, schema `private` (not reachable from the web) |
| Sign-up, recovery codes, account deletion | Supabase edge function `account` (`supabase/functions/account`) |

## Turn the website on (once)

1. Repo **Settings > Pages > Source**: choose **GitHub Actions**.
2. DNS for `cardinalsystems.org`: add a **CNAME** record, name `zerobloat`, target `cardinalf1.github.io`. On Cloudflare, set it to "DNS only" until GitHub has made the certificate.
3. **Settings > Pages > Custom domain**: `zerobloat.cardinalsystems.org`, then tick **Enforce HTTPS** when it becomes available.
4. **Actions > Website > Run workflow**, or push to `main`.

## Google sign-in (optional, free)

The "Continue with Google" button shows up on the website by itself once Supabase has Google turned on. The client secret goes only into Supabase.

1. Google Cloud Console: make a project, set up the OAuth consent screen (External), publish it.
2. Create an OAuth client ID, type **Web application**. JavaScript origin `https://zerobloat.cardinalsystems.org`. Redirect URI `https://rtohgtwswxurjtdwarqy.supabase.co/auth/v1/callback`.
3. Supabase **Authentication > Sign In / Providers > Google**: turn it on, paste the client ID and secret.
4. Supabase **Authentication > URL Configuration**: Site URL and redirect URL `https://zerobloat.cardinalsystems.org/`.

## How it works

- **The account is the real copy.** Progress, modules, banks, theme, custom themes and settings are saved to Supabase. The device keeps a copy per account in IndexedDB so the site works offline, and signing out clears it (with a warning if something hasn't been saved yet).
- **Shared lessons.** `shared_modules` points at one copy of `modules/sat-digital.zbmod.json`. The `account` function fetches it from `main` when it changes: every 6 hours, or at once by sending it `{"do":"seed"}`.
- **No email.** Supabase's built-in mail only reaches the project's own team, so accounts use a username, a password and a one-time recovery code. A username maps to an address ending in `.invalid`, which can never receive mail.
- **Sync.** Every answer, read mark, card rating, flag, note, test and setting is one row in `items`. Devices ask for rows after the last revision they saw, then send what changed. The newest change to a row wins.
- **Modules** are private, and nobody else can open them, admins included. Sending one to the marketplace puts a copy at `<owner>/review/`. An admin opens that copy and approves it or rejects it with a reason. A waiting or listed copy can't be swapped or deleted by its owner. Banks are stripped from anything sent in.
- **Question banks** go to `<owner>/bank/<module>/`, and only the owner can open them. The exception is an admin's SAT bank, which people with full SAT access can open. Storage and table policies check that on every request, and the app drops the questions when access ends. Someone with access can still copy what they see.
- **Reports.** Three different people reporting a module hides it until an admin looks. 
- **Admins** get a console at `#/admin`. To make someone an admin: `insert into private.admins select id from profiles where username = 'NAME';`
- **Log.** `private.logs` keeps 30 days, tidied hourly, up to 400,000 entries (about 110 MB; the oldest sync entries go first). Failed sign-ins and page errors are reported by the app, so a changed app could leave those out. Supabase's own API logs last 1 day on the free plan.
- **Lost login.** An admin makes a one-use code that lasts a day. Only its hash is stored.
- **Suspended** people are signed out, and every table and file refuses them.
- **Safety.** `source/src/safe.js` cleans every module file before it's drawn, interactives run in a sandboxed frame, and the website's content security policy limits where the page can connect.

## Limits

Per account: 100 modules, 5 MB per module zipped, 15 MB per question bank zipped, 40 MB in total. The site stops taking files at 900 MB of the free 1 GB. Free Supabase projects pause after a week without activity and have no backups.

Students under 18: check what India's DPDP Act asks for (a parent's consent) before opening sign-ups widely.

## Tests

`source/examples/cloud_test.js` covers sign-up, two-device sync, settings, banks, full SAT access, approvals, the console, suspending, hostile modules and going offline. It needs a stand-in for Supabase and never touches the live project.
