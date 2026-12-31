# The website, accounts and marketplace

zeroBloat is still one offline file that needs no account. The website is the same app, except that it asks people to sign in first and gets its lessons and modules from the server.

| Piece | Where it lives |
|---|---|
| The app | GitHub Pages, built by `.github/workflows/pages.yml` on every push to `main` |
| Accounts, synced progress, module listings | Supabase Postgres (`supabase/migrations`) |
| SAT lessons, module files and question banks, gzipped | Supabase Storage, bucket `modules` (private) |
| Activity log, admins, who has the SAT | Supabase Postgres, schema `private` (not reachable from the web) |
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

## AI for teachers and admins (optional)

Off until an admin turns it on, and students can never use it.

1. Supabase **Edge Functions > Secrets**: add `GEMINI_KEY_1` and `GEMINI_KEY_2` (up to `_9`). For another service that speaks the OpenAI format, add `AI_URL` (its address up to but not including `/chat/completions`), `AI_KEY_1` and `AI_KEY_2`. Keys go nowhere else: not in the repo, the site or the database.
2. On the site, **Admin > AI**: pick the service, tick **AI is on**, save, then press **Try the keys**. Leave the model empty: the light Gemini models do the marking (about 500 requests a day for each free project), stronger ones read answer keys (about 20), and when one runs out another takes over.

Google counts its limits per project, so two keys only add up if they come from two different Google projects. Read [Google's Gemini API terms](https://ai.google.dev/gemini-api/terms) before turning it on; they say who an app using Gemini can be for. On Google's free plan, people at Google may read what's sent; the paid plan doesn't use it.

## Making modules (optional)

Off until an admin turns it on in **Admin > AI > Making modules here**.

1. Add a key for each AI company you want to use. Keys are checked with the company, encrypted in Supabase Vault and never shown again. This is separate from the marking keys above. If both come from the same Google project they share its limits, which is what the kept-back part of the day is for.
2. Set the limits and tick **Everyone can make modules here**.

- **Limits, all checked on the server.** 3 chapters a day for a person, 1 for an account in its first week, 12 for everyone together. An Explorer chapter counts as two. A module that fails after sending requests still counts, and each module has a ceiling of 60 requests plus 50 a chapter over its whole life. One module at a time for a person, three people at once, five in line. Change one person's limit on their page in **Admin > People**.
- **Free keys:** modules use at most 80% of each model's day. The database counts the request before it's sent, so requests at the same moment can't go over. **Keys that pay** have a limit in dollars a month, and the most a request could cost is set aside first.
- **People's own keys** are used only for their own modules and don't count towards these limits. One key for each company, and keys of one company are never added together.
- **The AI Studio app:** the link is a setting on the same page. zeroBloat leaves `fullscreenApplet` out of it so that AI Studio's own bar, with Remix, stays in view.

A module is a row in `private.maker_runs`, written by the `maker` function in turns of at most 150 seconds. The open page starts the next turn, and a job in the database does it once a minute when the page is closed. Files people add are deleted once they've been read. Deploy `supabase/functions/maker` with `verify_jwt` off, like `ai`: it checks the sign-in itself. New models go in `MODELS` in `providers.ts`, teaching styles in `styles.js`, which the app and the prompts share.

### Finding syllabuses and papers (optional)

Off until **Admin > AI > Finding syllabuses and papers** has a [Tavily](https://app.tavily.com) key. The free plan needs no card and has 1,000 searches a month. One press uses 3.

- `find` (`supabase/functions/maker/find.ts`) searches and reads up to 8 pages for PDF links. `get` fetches one PDF of up to 10 MB: public https addresses only, checked again after every redirect, within robots.txt, 80 files a day each. A site whose robots.txt has `ai-input=no` or `use=reference` is linked, not copied. Search results aren't stored, as Tavily's terms ask.
- `realcheck.js` decides whether a file looks real. It runs in the browser on words read by PDF.js, which `source/tools/pdf.py` puts in `pdf/` on the site. It can't prove that a file is real.
- **Official websites** on the same page: the pages shown for each board. With "List its files" ticked, the `maker` function reads them once a week and keeps names, years and links. Read a website's terms before ticking it.

## How it works

- **The account is the real copy.** Progress, modules, banks, theme, custom themes and settings are saved to Supabase. The device keeps a copy per account in IndexedDB so the site works offline, and signing out clears it (with a warning if something hasn't been saved yet).
- **The SAT is by invitation.** The lessons, their 222 questions, the drills and the admin's bank come with one switch per person in **Admin > People**. The server lists and opens the files only for those people. Take it back and it leaves their device the next time they sync. There is one copy of the lessons, in `shared/`, and it isn't in this repository. An admin replaces it in **Admin > Storage**. A class can use SAT lessons and questions, but only students who have the SAT can open them.
- **The graphing calculator is for everyone.** `calc/` on the site holds zeroBloat's own calculator page plus GeoGebra (28 MB with MathLive), which draws the graphs. The two are downloaded by `source/tools/calc.py` when the site is built, checked against pinned hashes, and never committed: GeoGebra's [licence](https://www.geogebra.org/license) is free for non-commercial use only and asks for credit with a link, so keep "Made with GeoGebra" on the graph and don't charge for the site without GeoGebra's agreement. The page has its own security policy and can only talk to this site.
- **Desmos is by invitation too.** One switch per person in **Admin > People** (`private.desmos_access`). The admin puts one `calculator.js` in from **Admin > Storage**. It's kept at `desmos/<hash>.gz` in the private bucket, and storage policies hand it only to people with the switch on. Nothing comes from desmos.com, and the site's security policy blocks that address. The browser keeps a copy for offline use and asks again each time it's online, so turning someone off removes it the next time they open the site with internet. Someone who has it could still save the file while they have access. Desmos's [API terms](https://github.com/desmosinc/policies/blob/main/api-terms.md) limit the free tier to personal use or a short internal trial, so get their permission before giving it to other people.
- **No email.** Supabase's built-in mail only reaches the project's own team, so accounts use a username, a password and a one-time recovery code. A username maps to an address ending in `.invalid`, which can never receive mail.
- **Sync.** Every answer, read mark, card rating, flag, note, test and setting is one row in `items`. Devices ask for rows after the last revision they saw, then send what changed. The newest change to a row wins.
- **Modules** are private, and nobody else can open them, admins included. Sending one to the marketplace puts a copy at `<owner>/review/`. An admin opens that copy and approves it or rejects it with a reason. A waiting or listed copy can't be swapped or deleted by its owner. Banks are stripped from anything sent in.
- **Question banks** go to `<owner>/bank/<module>/`, and only the owner can open them. The exception is an admin's SAT bank, which people given the SAT can open. Storage and table policies check that on every request, and the app drops the questions when access ends. Someone with access can still copy what they see.
- **Reports.** Three different people reporting a module hides it until an admin looks. 
- **Admins** get a console at `#/admin`. To make someone an admin: `insert into private.admins select id from profiles where username = 'NAME';`
- **One person's page** (`#/admin/people/<username>`, `20261230120000_person_dashboard.sql`). `admin_person` counts someone's answers and read marks in the database and returns totals by day and by module. It never returns an answer, the text of a note or a teacher's mark. Messages (`private.messages`) reach the person once with `my_access`. Notes (`private.admin_notes`) are only for admins. Signing a device out stops it renewing its sign-in, so it can keep working for up to an hour; suspending someone works at once.
- **Log.** `private.logs` keeps 30 days, tidied hourly, up to 400,000 entries (about 110 MB; the oldest sync entries go first). Failed sign-ins and page errors are reported by the app, so a changed app could leave those out. Supabase's own API logs last 1 day on the free plan.
- **Lost login.** An admin makes a one-use code that lasts a day. Only its hash is stored.
- **Suspended** people are signed out, and every table and file refuses them.
- **Classes.** An admin ticks **Teacher** for someone in the console. Everything about classes sits in schema `private` and is reached only through functions that check who's asking (`supabase/migrations/20261224120000_classes.sql`). A teacher sees a student only while they're in the class, and only the last 30 days: work the teacher set, plus practice in modules given to the class since the student joined. Practice isn't copied, it's read from the student's own answers. Module copies for a class go to `<teacher>/class/` and get an id made by the server, so a teacher can't use another module's id to read private practice.
- **Tests** are marked in the database. A question goes out with a fixed list of fields and no answers, the clock is the server's, and a test left open is closed with whatever was saved. Homework shows answers as people go, so it holds them.
- **Exams** are tests with a `paper` (sections, choices, reading time, grades) and marking points per question (`20261225120000_exams_and_ai.sql`). In "answer any N" the best N count. The key stays on the server until results are released.
- **Graded homework** (`20261226060000_graded_work.sql`) works like a test without the clock: `assignments.hold` is on, so the server keeps the answers, marks and feedback back until the teacher sends the grades. Written questions need an answer key before the work can be set. Homework with "Show the answer after each question" has `hold` off and works offline.
- **AI.** The `ai` function (`supabase/functions/ai`) does its own sign-in check, so deploy it with `verify_jwt` off, like `account`. `ai_start` decides who may ask, counts the daily limit and hands over the question, key and answer with no names. Suggestions land in `private.ai_marks`, which only the teacher's pages read. The admin's assistant gets P1, P2 instead of usernames, and can only propose changes; the console makes them through the normal admin functions after a click.
- **Two months.** Class results: 30 days for the teacher, days 31 to 60 for an admin (`#/admin/classes`), then deleted by an hourly job.
- **Safety.** `source/src/safe.js` cleans every module file before it's drawn, interactives run in a sandboxed frame, and the website's content security policy limits where the page can connect.

- **Running code.** Python and Java run in the visitor's own browser, so they cost the server nothing. `run/` holds the engines (from the repo) and `run/lib/` the Python libraries, about 50 MB, which the Website action downloads with `source/tools/libs.py`. Every file is checked against a hash built into the app, on the build machine and again in the browser. If a library can't be fetched or doesn't match, the action stops and the old site stays up.

- **Translation** also runs in the visitor's browser. `tr/` holds Mozilla's engine (from the repo) and the language models, about 320 MB, which the Website action downloads from Mozilla with `source/tools/langs.py` and checks by hash. GitHub Pages allows 1 GB for the whole site, and Wikipedia takes most of what's left, so there's little room for more languages. If Mozilla withdraws a model, the site still goes up without that language: run `langs.py` with no arguments to pick the current ones.

- **Wikipedia** is a copy of Simple English Wikipedia in `wiki/`, so a network only has to allow the site itself. The Website action takes Kiwix's newest edition without pictures, checks it against the SHA-256 Kiwix publishes, and repacks it with `source/tools/wikipack.py` into files of about 250 KB that a browser fetches one at a time. The result is kept in the action's cache and made again when Kiwix has a newer edition or the tool changes. If Kiwix can't be reached, the last pack is used; if there's none, the action stops and the old site stays up. wikipedia.org is contacted only by someone who turns on **Full Wikipedia**.

## Limits

Per account: 100 modules, 5 MB per module zipped, 15 MB per question bank zipped, 40 MB in total. The site stops taking files at 900 MB of the free 1 GB. Free Supabase projects pause after a week without activity and have no backups.

Check what India's DPDP Act asks for before opening sign-ups widely. The app doesn't ask teachers for a parent's permission: a student reads what the teacher will see and presses Join.

## Tests

`source/examples/cloud_test.js` covers sign-up, two-device sync, settings, banks, SAT access, approvals, the console, suspending, hostile modules and going offline. `source/examples/classes_test.js` runs a class from the first code to the parents' report, and `classes_stats_test.js` checks the Analytics tab on a made-up class whose figures are known, and `classes_rules_test.py` checks straight against Postgres who can read and change what. `exams_test.js` and `exams_rules_test.py` do the same for exams and AI, with a made-up AI service. `maker_test.js` makes modules with made-up AI companies, and `maker_rules_test.py` checks the limits and that no key gets out. They need a stand-in for Supabase and never touch the live project.
