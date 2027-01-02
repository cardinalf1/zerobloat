# Changelog

zeroBloat uses [semantic versioning](https://semver.org): **MAJOR.MINOR.PATCH**.
- **MINOR** goes up with every merged pull request that adds features.
- **PATCH** goes up for a release that only fixes things.
- **MAJOR** goes up when the app changes what it is, or when an old module or backup file stops working.

The app shows its version at the bottom of the home page and writes it into every backup. Each release below names the merge commit in `main` it shipped in.

## 2.30.0
- Make a module has its five steps back, each option in plain sight again: what you're studying, your files, the teaching style, details, and who writes it. The "Being made" button, page and live progress stay.
- The page of a module being made no longer swallows a click or loses the keyboard's place when it refreshes, and "Being made" shows up by itself after signing in or coming back online.

## 2.29.1 (PR 46, b502c65)
- Clickable terms stay in their own subject. Before, a term from any module was linked in every lesson, so a Maths lesson could link to Chemistry.
- Symbols and very short made-up forms are never linked. "A" for Helmholtz free energy used to match the ordinary word "a".
- The same term in two subjects keeps both meanings, and search says which subject each one is from.

## 2.29.0 (PR 45, 318310c)
- Every module shows how long it takes (Raghav), in your library, on the subject page, in Settings and on the marketplace, plus how much is left once you've started. Chapters and lessons show theirs too.
- The AI that writes a module decides the minutes for each lesson. The copied prompts, zeroBloat's own maker and the module skill all ask for it (`minutes` in JSON, `@minutes` in zeroBloat text).
- A lesson without a believable number gets an estimate from its words, checks and interactives, so older modules have a time as well. Hover over a time to see which kind it is. Cards and questions are extra.
- New: `source/src/times.js`, migration `20270102080000_module_minutes.sql`, test `times_test.js`.

## 2.28.0 (PR 44, 0c2414f)
- **Being made**: one page lists every module that's being made, with live progress, what's being written right now, what's in line and what needs you. A button at the top of zeroBloat shows how many there are on every page, and the same list sits above the steps of Make a module. Each module's own page has its own address, so going back and coming back works.
- Make a module has three steps instead of five: what you're studying, your syllabus and files, and make it. The teaching style, special instructions, number of questions, language and exam date are folded away in the last step, and everything in them can stay as it is. After you press Make it, the steps are ready for the next module.
- Flashcards and clickable terms come into the module while it's being made. Before, they only came at the very end.
- The meaning of a term is the meaning: a joke an AI put in front of it, and short forms it made up, such as "sys" for system, are left out. This also works for modules you already have.
- When a model takes too long, the next best one gets the job. An interactive that's too slow twice is left out, so the questions and the finished module no longer wait for it.

## 2.27.1 (PR 43, 086be7e)
- Make it works with big files. Saving a syllabus PDF of a few MB could take longer than the 8 seconds the database gives a request, so it was cancelled and nothing started. It now gets 60 seconds.
- The button says "Sending your files…" while it works and can't be pressed twice, and a bar moves while the plan is being made.
- New: migration `20270102070000_maker_big_files.sql`.

## 2.27.0 (PR 42, 2c784fe)
- Instant results for tests (Raghav). The New work page now asks when students see their score and the answers: as soon as they hand in, when everyone's time is up (as before), or when you send them. It can be changed later under Edit.
- With "as soon as they hand in", each student gets their own result straight away, and someone still writing sees nothing. Written answers still wait for the teacher. Exams still go back only when you send them.
- The result page has "How you did": right, wrong and blank, each topic, time on right and wrong answers, the question that took longest, wrong answers given too fast, and changed answers. The list shows your pick next to the right answer, and one button opens everything you missed.
- New: migration `20270102060000_instant_results.sql`, test `instant_test.js`.

## 2.26.1 (PR 41, d01d16f)
- Sliders keep their ends while they move. Dragging or playing one past 5 used to double its limits again and again, into the billions. Dragging a point made of sliders did the same.
- A slider's ends now change only when you type a number they don't reach, or set them yourself.

## 2.26.0 (PR 40, dc40f5c)
- Finds the syllabus and papers (Raghav). In the Files step of Make a module, one button searches the web, opens the PDFs and shows what it found. You choose what goes in.
- Every PDF is checked, found or dropped in: board, subject, class, exam year, marks, format, words such as "guess paper", and whether another website has the same text. It says "From the board's own website", "Matches another copy", "Looks right, one source" or "Doubtful", with the reasons and the link. Doubtful papers stay out unless you tick them, and their questions don't get an exam year unless you say the paper is real.
- Takes out the AI Studio app (Raghav): the choice, its guide and its setting in Admin. The two ways left are your own AI and zeroBloat's maker.
- The syllabus is never ticked for you. You open it, check it's the right one and say so before writing starts.
- Websites that only allow links are left alone, and so are pages closed by robots.txt, logins and file-sharing sites. Those files get a link to open yourself.
- "Get them yourself from the official website" lists CISCE's syllabuses and specimen papers by subject and year, read once a week as links only, and the official pages for CBSE, AP, SAT and Cambridge. Admin > AI can add more.
- The copied prompt has the official links and asks your AI to show the syllabus and its year before it builds.
- Up to 30 files in a module (was 15), newest papers first, no duplicates.
- Admin > AI: the search needs a free Tavily key. Limits: 5 searches a day each, 30 for everyone. Only counts are kept, never what people searched for.
- New: `supabase/functions/maker/find.ts`, `boards.ts` and `realcheck.js`, `source/src/findfiles.js`, `source/tools/pdf.py` (PDF.js for the site), tests `find_test.js`, `files_test.js`, `realcheck_test.mjs`.

## 2.25.0 (PR 39, db1ce5c)
- zeroBloat makes modules itself (Raghav). The last step of Make a module now has three ways, each with who it's for, what you need, how good it gets, its limit and its steps: your own AI by copying a prompt, zeroBloat's own maker, and the Module Maker app in Google AI Studio. There's a short paragraph to read, and clicking the word in it goes on.
- zeroBloat's maker writes in front of you, up to 10 chapters at once, and each lesson can be opened when it's finished. It carries on with the page closed, waits when the day's AI limit is used up and goes on after the reset. A second model works out every answer again.
- The admin adds one key for each AI company in Admin > AI (Google, Anthropic, OpenAI, Groq or another), and each job goes to the best model. Anyone can add a key of their own, for their own modules only, with steps for a free Google one.
- Limits: chapters a day for one person, for accounts in their first week and for everyone, another limit for one person on their page, a part of each free model's day that is kept back, and a monthly limit for keys that pay. Admin > AI shows who used what today and has a stop button.
- The AI Studio app opens beside zeroBloat, which shows what to press one step at a time, copies your choices and takes the finished file.
- Any board, class, subject or exam, special instructions, another language, and a step for all your files: PDF, photos, Word, PowerPoint and text.
- Sixteen teaching styles, from General explanation to caveman, or write your own. The style goes into every prompt, the one for Claude included, and zeroBloat's maker checks for it. Every style starts a lesson with something interesting, has no filler and keeps to the syllabus. Only Explorer mode goes beyond it, on screens at the end that are labelled and don't count towards the lesson.
- Admin > People: tick "Under 18" for a person or a class, and only the companies you allow are used for them.
- New: `supabase/functions/maker`, `source/examples/maker_test.js`, `maker_rules_test.py`.

## 2.24.0 (PR 38, 652de1d)
- A graphing calculator for everyone (Raghav). Graph, 3D graph and Calculator now work for every account and signed out, not only for people with Desmos. People the admin switches Desmos on for still get Desmos.
- It works the way Desmos does: type maths, get sliders for the letters, tables, regressions, lists, `{x>0}` limits, polar and parametric curves, inequalities, derivatives, integrals and sums, statistics, points you can drag, and tap a curve for its zeros, turning points and crossings. There's a keypad, undo, folders, notes, colours, and it follows your theme.
- Lesson graphs, the graph buttons under plots and questions, drills and SAT test mode all draw with it. For people without Desmos those buttons say "graph" instead of Desmos. Typing "desmos", "geogebra" or "graph" in the / menu opens it.
- The list, keypad and maths are zeroBloat's own (`source/calc/`). GeoGebra draws the graph and is credited on it. It's served from the site, so nothing contacts geogebra.org or desmos.com. After its first use on the website it works with no internet; a downloaded copy of the app needs internet for it.
- Not in it: Desmos actions, shading inside polar curves, solid 3D inequalities, the t distribution, `with`, and Desmos geometry.
- What you graphed in the panel is still there after closing the app.
- Popup panels no longer have square bottom corners over a rounded frame.
- New: `source/tools/calc.py` fetches GeoGebra and MathLive for the site, and `source/examples/calc_test.js` runs in three browsers as the "Graphing calculator" check.

## 2.23.0 (PR 37, 32410fd)
- Wikipedia without Wikipedia (Raghav). The Wikipedia tab now reads zeroBloat's own copy of Simple English Wikipedia, served from the same address as the site, so it works where wikipedia.org is blocked. Every article is there with its text, tables, maths and references, but no pictures.
- wikipedia.org is contacted only while the new **Full Wikipedia** switch is on. It starts off, it's at the bottom of the tab, and it brings back the English one with pictures.
- Search in our copy goes by title and other names for the same thing ("Also called"), not by words inside articles.
- School mode works on both. Each article credits its authors and names its licence.
- The online check no longer asks wikipedia.org either. The unused way of sharing a `.zim` from another server (`--wiki-url`) is gone.
- The website build makes the copy from Kiwix's newest file with `source/tools/wikipack.py` and keeps it between builds.
- New: `source/examples/wiki_own_test.js`, run on the real copy in three browsers by the "Wikipedia copy" check. It replaces `wiki_online_test.py`.

## 2.22.0 (PR 36, bbc6bdf)
- A page for each person (Raghav). In Admin > People, click someone to see their activity calendar, questions answered, how many were right, time spent, lessons read, progress by module, classes, modules, devices, storage and recent log.
- Everything you can do to an account is on that page: SAT, Teacher and Desmos switches, lost login, suspend and delete, add to or take out of a class, hide a module or take it off the marketplace.
- New: send someone a message (they see it once, the next time they open zeroBloat, never during practice or a test), keep a private note, sign out one device or all of them.
- The admin sees totals only, never answers, the text of notes or marks from a teacher. The privacy text at sign-up and in the account page says so.
- New: `source/examples/person_test.js` and the `person_dashboard` migration.

## 2.21.0 (PR 35, 2a9e0b9)
- Desmos is by invitation (Raghav). Admin > People has a **Desmos** switch for each person, and it starts off for everyone except the admin. Before this, everyone signed in had it.
- The calculator now comes from zeroBloat's own private storage. The website never contacts desmos.com, its security policy blocks that address, and the Desmos key is no longer given to anyone's browser. The admin puts the calculator in once from Admin > Storage.
- Turning someone off removes the calculator from their browser the next time they open zeroBloat with internet. Copies the website saved for everyone before are removed the same way.
- Without Desmos, the graph and calculator tabs say why, lessons list what each graph plots, and the app's own plots and 3D scenes work as before.
- On the website, Settings > Desmos no longer takes a personal key, because that needed desmos.com. Loading your own `calculator.js` still works. The downloaded app still takes a key.
- New: `source/examples/desmos_access_test.js` (replaces `desmos_web_test.py`).

## 2.20.0 (PR 34, 512ff45)
- Step through code (Raghav): every Python and Java editor has a **Step through** button. It shows the line that runs next, every variable, list, object and function call, what changed, and what has been printed so far. Go forwards, backwards, drag the slider, use the arrow keys or press Play.
- Two names for the same list or object point to one numbered card, so shared lists, linked lists and recursion make sense.
- Errors are shown on the line where they happen, and programs that ask for input ask at the right step. Recording stops after 1,000 steps, so an endless loop can be looked at too.
- Modules can open a program straight into it with a `trace` button on any block or question. The full module instructions and the short Gemini and ChatGPT prompt both explain when to use one (`@trace` in zeroBloat text).
- Java has no built-in way to do this, so zeroBloat writes recording calls into a copy of the program before building it. The few programs it can't follow say so, and still run as before.
- New: `source/src/stepbox.js`, `source/src/steps.js`, `source/skill-tools/steps_patch.py` and the `steps` part of `source/examples/live_test.js`.

## 2.19.0 (PR 33, bf9cd21)
- Desmos 3D (Raghav). The `/` panel has a **3D graph** tab next to the 2D one, in your theme's colours. It uses the Desmos you already have, so there's nothing new to set up.
- Type `z = x^2 - y^2`, `x + 2y + 3z = 6` or `(1, 2, 3)` in the `/` menu to plot it in 3D. `xy` now means x times y there.
- Modules can have Desmos 3D graphs (the `desmos3d` block) and a **Visualize in Desmos 3D** button on any block or question. Only the graphs near the screen are kept running, so a lesson can have many.
- The module instructions and both prompts ask for those buttons wherever something has an equation in x, y and z. Gemini and ChatGPT write them as `@desmos3d`.
- If a Desmos key has no 3D, the app says so and lists the equations. The app's own 3D scenes don't need Desmos and work as before.
- New: `source/examples/desmos3d_test.js`, `source/skill-tools/desmos3d_patch.py`.

## 2.18.1 (PR 32, 1e73338)
- The language check in the module instructions is stricter (Raghav), and no longer trips on names that happen to contain a listed word.

## 2.18.0 (PR 31, adb3307)
- Make a module has one funny voice instead of two, and it's toned down (Raghav). Answers saved with either old voice move to it.
- The age notices on the front page, the sign-up page and in Admin > AI are gone. Admin > AI links to Google's own terms instead.
- `build.py` no longer has `--clean`: there's no separate voice file left to leave out.

## 2.17.0 (PR 30, 7b7dbcd)
- Making a module with Gemini or ChatGPT is much easier (Raghav). They get a short prompt (about 9,000 characters instead of 62,000) and send the module in parts, each a small file: add the part, type "next", repeat. zeroBloat joins the parts. The old prompt was about twice what Gemini's message box takes and filled half of what its free plan can remember.
- The parts are `.txt` files in a simple format, because Gemini can make those and can't make `.json`. If the AI shows a part in the chat instead, copy it and press **Add what I copied**.
- The page shows how many lessons and questions are in. If the chat gets lost, or something in a part can't be used, it writes the exact message to send. A new chat picks up where the last one stopped.
- Claude still gets the full instructions and hands over one finished file.
- Any document works as a source, from any publisher or board: say what your files are, or paste the syllabus straight into the page. The syllabus still decides what goes in.
- Imports are forgiving: chat around the file, several code blocks, stray commas, loose quotes, LaTeX backslashes and answers given as letters are fixed on the way in. A file that stops half way keeps everything that was finished. `.txt` and `.md` files work too.
- Graph formulas that start with a minus sign, like `-x^2`, now draw.
- New: `source/src/easy.js`, `source/examples/easy_test.js`, and "zeroBloat text" in `MODULE_FORMAT.md`.

## 2.16.1 (PR 26, b13352d)
- Chapter numbers are solid instead of outlined. The outline showed the seams where a digit's shapes overlap, and neighbouring digits ran into each other.
- "Chapter" sits above the number, so both line up with the chapter's title.

## 2.16.0 (PR 29, 3fa3b5a)
- The `/` panel's tab pill is smaller: it hugs its icons and grows as the open tab's name slides out, with a springy pop on the icon. Hovering a tab peeks at its name. Reduced motion turns the animation off.
- The tabs never get cut off. In a narrow window or a thin floating panel the tools take the top row and the tabs share a full row; very narrow panels show icons only.
- Translate has a clear **Google Translate** button, always there. It opens Google Translate in a new tab with your text and languages filled in (nothing goes to Google until you press it).
- Wikipedia shows the whole English article. Pages saved before 2.14.0 were Simple English copies and could be shown again for up to a week; saved pages are now kept per wiki, so the full article is fetched.

## 2.15.0 (PR 28, 073ada5)
- The `/` panel looks better. Tabs are icons in one tidy row, and the tab you're on shows its name (wide panels show every name). Docking, ＋ and close sit together in one toolbar with matching icons. School mode is a switch, and the Back and Swap buttons match the rest. Plain buttons inside the panel get a soft, bordered look in every theme.
- Pin a floating panel anywhere (Raghav): the pin button keeps it where you dragged it. Clicks elsewhere and Esc leave it open until you unpin or close it, and a pinned panel has an accent ring. The main panel's pin is saved in your settings. Docked panels don't need a pin.
- New test: `source/examples/panel_pin_test.py`.

## 2.14.0 (PR 27, 8784b1b)
- Wikipedia follows one rule (Raghav): online, it's always the full English Wikipedia (en.wikipedia.org), live, with school mode filtering it, even when a `.zim` file is loaded. Offline, it's your own `.zim` file, or nothing. The source picker and the shared copy are gone. Live articles kept on the device aren't shown offline.
- Wikipedia pictures load again. Since early 2026 Wikimedia rate limits thumbnails at widths outside its standard steps (20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920, 3840; see phabricator T402792), and answers 429. Every picture is now asked for at the next standard width up, or as the original file when that's smaller.
- A picture that still doesn't load leaves a note saying why: Wikimedia refused it (with the status), your network blocked upload.wikimedia.org, or this is a downloaded file, where Wikimedia refuses pictures because there's no referrer. The note links to the picture.
- Tests: `wiki_img_test.py` now checks non-standard widths and the note; `wiki_online_test.py` checks the online/offline rule.

## 2.13.0 (PR 25, c8e07ab)
- Clear levels inside a subject: **Subject, Unit, Chapter, Lesson**. A unit is one entry of the official syllabus, with its marks. A module is only the file chapters arrive in, so it is no longer shown as if it were a level.
- The subject page puts chapters under their units, in syllabus order, whichever module they came from. It shows each unit's marks and how much of it is read, and says how many units on the syllabus have no chapters yet. Lesson pages, the home page, search, Practice and the teacher's question picker use the same levels, and Practice can take a whole unit at once.
- Modules: `unit` on a chapter names its syllabus unit, and lessons are now called `lessons` in the file. Older modules need no change: `submodules` still works, and the app finds each chapter's unit from its `group` or its syllabus wording. Progress is untouched.
- **A module that uses `lessons` needs app 2.13 or later.** An older downloaded copy shows its chapters without lessons.
- The module prompt, the skill and `MODULE_FORMAT.md` explain which level is which. The prompt passes on the unit names already in your app, and the skill's validator rejects a chapter whose unit isn't on the syllabus.
- New test: `source/examples/levels_test.js`.

## 2.12.0 (PR 24, b99eddf)
- Modules teach the syllabus and nothing else. The prompt on the Make a module page, the module skill and `MODULE_FORMAT.md` now start with that rule: notes, textbooks, past papers and other boards' books only fill in what the syllabus lists, and everything else in them is deleted.
- The prompt no longer lets the AI work from a syllabus it remembers. If it can't find the official one, it asks for it.
- Each lesson names the syllabus words it teaches in `covers`. The skill's validator rejects a lesson whose words aren't in the chapter's syllabus, and points out syllabus lines no lesson covers. Modules without `covers` still import and work as before.
- New test: `source/examples/scope_test.js`.

## 2.11.0 (PR 23, aba37f8)
- One flow for homework, tests and exams: add questions, students hand in, check the answers, send the grades back. The work's own page always shows the next step.
- Adding questions is one page. Write one, paste a whole paper with or without its answer key, or pick from a module. If the paper is messy, the AI can sort it into questions. It never makes up an answer that isn't there.
- Written questions need an answer key before graded work can be set.
- The AI checks every written answer against the key and writes feedback for the student. The teacher can take the clear ones in one press, change any mark or comment, or mark it all by hand. Students still have no access to AI.
- Homework is graded by default: answers, marks and feedback stay on the server until the teacher sends the grades back. "Show the answer after each question" gives the old kind, which also works offline.
- Each student has a dashboard: average, what's to do, grades over time, topics from weakest, and every grade with its feedback. The home page says when a grade is back.
- Teachers see every student against every question, and for each student every answer with its time, the class's time, changed answers, rushed and blank ones.
- One teacher can have the AI check 1,000 answers a day (it was 300). Google's own limits still apply.
- Migration: `20261226060000_graded_work`. The `ai` function has to be deployed again.

## 2.10.0 (PR 22, fd24820)
- Desmos for everyone on the website. The admin saves one Desmos key in Admin › Storage. Everyone signed in then gets the graph and calculator with nothing to set up: their browser fetches Desmos once, or loads it as a script if Desmos won't let it be fetched, and keeps a copy for offline use. The key is kept in the account database (`private.app_keys`, read through `desmos_key()` by signed-in, unsuspended accounts). It is never in this repository or in the page. The trial notice stays.
- Signed out on the website, the graph tab says to sign in instead of asking for a key.
- New test: `source/examples/desmos_web_test.py`. Migration: `20261225220000_desmos_for_everyone`.

## 2.9.0 (PR 20, 134f1ed)
- The Translate tab has a Google Translate link when you're online. It opens Google's website with the text and language filled in. Nothing is sent to Google unless you press it.
- In Chrome, a Python or Java program that flooded the page with messages could leave 3D scenes and interactives blank for a while after it was stopped. It is now cut off sooner.

## 2.8.1 (PR 21, 64d1f86)
- Completion counts lessons read and nothing else. The % on the home page, the subject page, each chapter card and the coloured spine used to mix in drills, practice questions and mug cards, so doing drills made a chapter look done. Drills still count in stats, mastery and "What to study first".
- A chapter with no lessons shows "No lessons" instead of looking complete.
- The Blackbook "Learn" suggestion says how often you get that skill right, instead of calling it "% there".

## 2.8.0 (PR 17, 38c46a5)
- Highlight any text and a bubble comes up, in the iPhone's order: Copy, Look up, Translate, Search, Wikipedia. Cut and Paste join where you can type. On a phone it sits below the text, clear of the phone's own menu.
- Translate on your own device: Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Urdu, French, Spanish and German. Hindi, French, Spanish and German also go back into English. Each language is one download of 15 to 28 MB, then it works with no internet and nothing you translate is sent anywhere.
- Practice and flashcards keep only Cut, Copy and Paste in the bubble. A teacher's test or exam has no bubble at all.
- Double-clicking a word shows the bubble instead of opening the dictionary straight away.
- On a phone, the tabs in the `/` panel are one row you can swipe instead of a tall list.

## 2.7.1 (PR 19, f6d8fa7)
- Fixed "UPDATE requires a WHERE clause" when saving the AI settings.
- The AI picks its own Gemini model: a light one with a high daily limit for marking, a stronger one for reading answer keys. When one reaches its limit, another takes over.
- One bad key no longer stops the other from being used.
- A class code you're typing no longer disappears when the page refreshes itself.

## 2.7.0 (PR 18, b7beee5)
- The SAT is only for people the admin picks. One switch per person in Admin > People covers the lessons, the 222 original questions, drills, tests and the admin's bank. The server checks it, so a new account sees no SAT at all. Taken back, it leaves the person's device the next time they sync; their answers stay in their account.
- Teachers with the SAT can still set it for a class, but only students who have it can open that work.
- The SAT lessons are no longer in the repository or the downloadable app. The default file now has no modules in it. An admin puts new lessons in from Admin > Storage.
- The front page for signed-out visitors talks about the app only.

## 2.6.0 (PR 16, 9e63430)
- Simpler pages for teachers. A class has six tabs instead of eight: modules, backups and files moved into Settings.
- Overview shows only what needs doing: answers to mark, what to teach next, and who to have a word with.
- New work asks for a title, a due date and questions. Notes, opening times, reading time, grades and full screen are under More options, and writing or pasting your own questions opens when you want it.
- Analytics starts with four figures, what stands out, two charts, and the student and topic tables. The rest is under More detail and More columns. A saved CSV still has every column.
- Fewer buttons and questions: rare actions on a student sit behind Change, and using AI suggestions no longer asks twice.
- Teachers no longer confirm that a class is 18 or older before Gemini marks. The admin sees Google's rule next to the AI switch.

## 2.5.0 (PR 15, 18c1111)
- Lessons can run Python and Java. Students edit the code, run it, type input when it asks, and press Check my code to test it. There's also a Code tab in the `/` panel.
- Python comes with NumPy, pandas, matplotlib, seaborn, SciPy, SymPy, scikit-learn, statsmodels, NetworkX and Pillow. Charts show under the code.
- Code runs on the student's own device in a locked box: no network, no files, no account, nothing from the app. Endless loops, endless printing and memory hogs are stopped.
- Python (6 MB), Java (4 MB) and each library download once, the first time they're needed, and then work offline.
- 3D scenes: vectors, planes, surfaces, solids, fields and molecules that turn, zoom, move and answer to sliders.
- Any block or question can have a "Run it live" or "See it in 3D" button. The module prompt, skill and format guide explain both, and the skill's checker covers them.
- Interactives now really have no network. The guide always said so, but some requests could get out.
- Java can't catch a null or a wrong array index yet. The program stops with the right message instead. Safari doesn't say which line a Java error is on.

## 2.4.0 (PR 14, 3605264)
- Exams: a paper with sections, instructions, "answer any 2 of 3", marks, reading time, a time limit, grades and an answer key. It can ask for full screen.
- Answer keys have marking points ("2 marks: names the law"). Type them, or paste a whole key and check what was read before it's used.
- Live desk: who's writing, how far they are, minutes left and how often they left the page. The teacher can add minutes for one student or everyone, or collect papers.
- Marking goes question by question, with names hidden if you like. A student's page shows the whole paper with marks, grade and a comment, and prints. A wrong key can be fixed after the exam and everyone is marked again.
- Results are released by the teacher. Students then see their marks, grade, the comment and what the marks were for. Marks save as CSV.
- AI for teachers: it reads written answers against the key and suggests marks with a reason. The teacher accepts, changes or ignores each one, and nothing is marked by itself. It can also match a messy pasted key to the questions.
- AI in the admin console: ask about people, classes and logs, or ask for a change. Changes wait for a button.
- Students can't use any of the AI; the server refuses them. It's off until an admin turns it on, has daily limits, and works with Google Gemini or any OpenAI-style service, taking turns between several keys. Usernames aren't sent.
- A test's clock shows as soon as a question opens, not up to a second later.

## 2.3.0 (PR 13, 2636d65)
- Analytics tab for teachers: averages and change over 30, 14 or 7 days, for homework, tests or practice. It charts each piece of work, answers each day, where the class sits, and how often "sure" was right.
- What stands out: students who are rushing, slipping, going up, gone quiet, leaving blanks, sure but wrong, or doing far better at homework than in tests. Questions that stronger students got wrong more often are listed too, since the answer may be wrong.
- Tables for topics, students and questions that sort and save as CSV.
- A student's page shows them against the class, and a piece of work shows its spread of scores and the usual time for each question.
- Teachers see results as soon as a student joins. The parent permission tick and the printed slips are gone. Students still read what the teacher will see before they join.

## 2.2.0 (PR 12, 0c2d913)
- Classes. An admin makes someone a teacher; the teacher makes classes and shares a class code or link. The admin can add students too. Either way nothing is shared until the student has read what the teacher will see and pressed Join. Leaving ends the teacher's view at once.
- Homework: questions and lessons picked from your modules, written by hand, or pasted from a chatbot, with a due date and a note. Students can do it offline, and their first try counts.
- Tests: opening and closing times, a time limit on the server's clock, extra time and second tries per student. Questions go out without their answers, the server marks them, and scores stay hidden until results are released.
- Class page for teachers: averages, missing work, a topic by student table, what to teach next (weakness times exam weight), students to have a word with, wrong options several people picked, and answers people were sure of but got wrong. Averages use first tries; missing work is counted separately.
- Catch-up: students get a lesson and ten questions on each topic they got under 60% in, and a teacher can set the same for everyone in one click.
- Modules for a class, without the marketplace check. The class copy gets its own id, so a teacher sees practice in that copy only.
- CSV files (a summary, and every answer), a prompt to paste into a chatbot with the class's numbers in it, follow-up questions pasted back in, and old files opened next to this month.
- Marking queue for written answers with part marks and notes, a printable report for parents, and printable permission slips. A teacher sees a student's results only after confirming permission.
- Class results stay 30 days for the teacher, with reminders to back up in the last week. Days 31 to 60 can be downloaded by an admin only, then they're deleted. Students' own history isn't touched.
- Admin console: Teacher switch, Classes tab, class events in the log, and a warning when the free plan's space is 70% used.
- The app notices it's back online as soon as the server answers.

## 2.1.0 (PR 11, c659f3f)
- The website asks people to sign in before anything else. Signed-out visitors get a front page that introduces zeroBloat and shows no modules, plus a proper sign-in page. The downloaded file still works with no account.
- Everything follows the account: theme, custom themes, settings and removed modules as well as progress and modules. The device only keeps a copy for offline use. Signing out clears that copy, and warns first if something hasn't been saved yet.
- The SAT lessons and their 222 original questions are kept once on the server for everyone signed in. The default file has the questions too.
- Question banks are saved to the account of whoever added them, privately. An admin can lend their own SAT bank to chosen people ("full SAT") and take it back; the server checks every request.
- The marketplace is checked. People send a module in, an admin previews it, then approves it or rejects it with a reason. Updates go the same way while the approved version stays up. Unsent private modules can't be opened by anyone else, admins included.
- Admin console: people (search, full SAT, suspend, delete, one-use reset code for a lost login), modules waiting and listed, reports, storage use and the activity log.
- Activity log: sign-ins, syncs, marketplace and admin actions and errors, kept for 30 days, admins only. No passwords, codes, tokens, IP addresses, answers or notes.

## 2.0.2 (PR 10, a3792de)
- Bubblegum, in light mode, is the default theme for anyone who hasn't picked one, on the website and in the downloaded app. It ignores the device's dark setting. A theme you've picked stays as it is.
- The saved theme now records whether you picked it. Copies saved before 2.0.2 on Chalkboard, the old default, move to Bubblegum. Any other saved theme, or Chalkboard picked in the theme menu, stays.

## 2.0.1 (PR 9, e89c3f7)
- Wikipedia pictures load again. Live articles asked Wikimedia for every picture with no Referer, and Wikimedia turns those requests away, so each picture failed and was dropped. Pictures now go out with the browser's normal referrer and get one retry.
- Pictures written in lazy markup (`data-src`, `srcset`, placeholder spans) show up instead of being dropped, in live articles and in `.zim` files.
- `.zim` pictures are also looked up under the older namespace spellings (`A/`, `I/`, `-/`), so files that split pictures from articles find them in both readers.
- Live articles no longer trip the website's `base-uri` security rule.
- New test: `source/examples/wiki_img_test.py` (website build, its CSP, real Parsoid picture markup, a Wikimedia mock that refuses picture requests with no Referer).

## 2.0.0
- Accounts: a username and a password, no email. A recovery code gets you back in if you forget the password. Google sign-in appears on the website once it's set up in Supabase.
- Synced data: answers, stats, lessons read, card ratings, flags, notes, tests and your own modules follow your account. Two devices merge instead of overwriting each other.
- Marketplace: browse and add other people's public modules, get their updates, report bad ones. Your own modules are private until you make them public. Question banks are never uploaded.
- Works exactly as before with no account and with no internet. When the connection drops, online features step aside and changes sync later.
- Website build: `build.py --web DIR`, published to GitHub Pages, and it opens offline after the first visit.
- Module files from other people are cleaned before they're drawn, so a module can't run code outside its sandboxed interactives. This also fixes three ways one could before: SVG images, formulas inside image descriptions, and plot sliders.

## 1.8.0 (PR 7, 0d911b7)
- The `/` popup closes when you click outside it, and `/` (or Esc, then `/`) brings it back exactly as it was. Panels pinned to an edge stay put.
- Wikipedia works online with no setup: live Simple English Wikipedia, in the zeroBloat article view and with school mode. The last 80 articles stay on the device, so they also open offline.
- Shared Wikipedia copy: a `.zim` file on a web server (for example Cloudflare R2) is read in small ranges, so nobody downloads the whole file. Set its address in the Wikipedia tab, or build it in with `build.py --wiki-url URL`.
- The source is picked automatically: your own `.zim` file first, then the shared copy, then live Wikipedia. When you're offline it falls back to your file. You can also pin a source.
- `window.Net` is a shared online/offline check.
- Maths in Wikipedia articles is typeset again.

## 1.7.0 (PR 5, 281a771)
- The SAT lessons are built into the default app, and you bring your own question bank. `build.py --empty` builds the app with no modules.

## 1.6.0 (PR 6, 15120ab)
- Interactives follow the student's theme (colours and fonts, live when it changes) and come with the zb kit: themed graphs with draggable points, sliders and layout pieces.
- The rules in the module-making prompt, format guide and skills now ask for better, more varied interactives.

## 1.5.0 (PR 4, e1990af)
- Learning loop for SAT: Learn this, mistake reasons, ten questions after a lesson, Up next, pacing and test history.
- Wikipedia articles are rebuilt as zeroBloat pages, with a school mode.
- Make a module: beginner steps for copying and pasting, a "research first" step, and modules sent in parts that join themselves.

## 1.4.0 (PR 3, 1954531)
- SAT test mode: one module, one section or the full adaptive test in Blackbook's test room, with resume, a break and a results page.

## 1.3.0 (PR 2, bfa76fe)
- Desmos built in and themed, several `/` panels at once, sums and plots from the search box, the zb logo, smooth scrolling, a theme menu, ASCII meteors and a fix for removing modules.
- A Blackbook tab for SAT subjects, with a drill builder, the calculator next to Math questions and `.blackbook` import.
- Answer positions are shuffled when a module is imported.
- Also includes the unreleased 1.2 work: themes with dark and light versions, Desmos blocks, a movable panel, KaTeX maths, HTML questions, grid-ins and difficulty levels.

## 1.1.0 (PR 1, a54e420)
- Themes, a new home page and the guided module maker.

## 1.0.2 (ea5d17d)
- First public version: the offline study app, the module format and the ISC Class XII Economics module.
