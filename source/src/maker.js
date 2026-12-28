/* ---------- make-a-module: a short questionnaire that writes one complete prompt ----------
   The answers, the whole zerobloat-module skill and the hand-back instructions go into one block of text,
   so the student never has to know what a "skill" is. All they add is their own papers or notes, if any. */
const MK = {step: 0, a: null};
const BOARDS = ['ISC', 'ICSE', 'CBSE', 'IB', 'IGCSE', 'A-Level', 'AP', 'State board'];
const CLASSES = {ISC: ['XI', 'XII'], ICSE: ['IX', 'X'], CBSE: ['IX', 'X', 'XI', 'XII'], IB: ['MYP 4', 'MYP 5', 'DP Year 1', 'DP Year 2'], IGCSE: ['Year 10', 'Year 11'], 'A-Level': ['AS', 'A2'], AP: ['Grade 11', 'Grade 12'], 'State board': ['IX', 'X', 'XI', 'XII']};
const SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Economics', 'Accounts', 'Business Studies', 'Commerce', 'Computer Science', 'Artificial Intelligence', 'History', 'Geography', 'Political Science', 'Psychology', 'Sociology', 'English Literature', 'English Language'];
const GOALS = {pass: ['Pass comfortably', 'Every syllabus point, the common question types, about 20 questions per chapter.', 20],
               score: ['Score high', 'Every syllabus point in depth, every question type, about 40 questions per chapter.', 40],
               top: ['Go for full marks', 'Every syllabus point in full depth, plus the tricky and rare question types, about 60 questions per chapter.', 60]};
const VOICES = {clean: ['Funny, classroom-clean', 'Jokes that carry the idea. Good for sharing with a class.'],
                genz: ['Make it funny', 'Gen Z texting energy that roasts the mistake, not you. Definitions stay in exam wording.'],
                plain: ['Plain and serious', 'Clear and friendly, no jokes.']};
if (!String(embedded('zb-voice') || '').trim()) delete VOICES.genz;   // the clean build ships without that voice
const MATS = [['syllabus', 'The official syllabus'], ['papers', 'Past papers or specimen papers'], ['schemes', 'Marking schemes or examiner reports'], ['notes', 'My notes or the textbook chapters']];
const AIS = {claude: ['Claude', 'Best at this. It writes the file for you.'], chatgpt: ['ChatGPT', 'Works. Sends it one chapter at a time.'], gemini: ['Gemini', 'Works. Sends it one chapter at a time.'], other: ['Something else', 'Any chat AI that can read files.']};
const andList = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
const blankMaker = () => ({board: '', cls: '', subject: '', scope: 'all', chapters: '', skipHave: true, goal: 'score', exam: '', pyq: '', voice: 'clean', weak: '', mats: {syllabus: true, papers: true}, ai: 'claude'});
function mkSave(){ prefs.maker = MK.a; savePrefs(); }
function mkHave(a){ return subjects().find(s => slug(s.board) === slug(a.board) && slug(s.class) === slug(a.cls) && slug(s.subject) === slug(a.subject)); }
function mkId(a){
  const base = [a.board, a.cls, a.subject].map(slug).filter(Boolean).join('-') || 'my-module';
  const extra = a.scope === 'some' ? slug(a.chapters.split('\n').map(x => x.trim()).filter(Boolean)[0] || '').slice(0, 30) : '';
  let id = extra ? base + '-' + extra : base, n = 2;
  while (realMod(id)) id = (extra ? base + '-' + extra : base) + '-' + n++;
  return id;
}
const chips = (name, list, cur) => `<div class="chips big">${list.map(v => `<button type="button" class="chip${slug(v) === slug(cur) ? ' on' : ''}" data-pick="${name}" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>`;
const choice = (name, obj, cur) => `<div class="choices">${Object.entries(obj).map(([k, v]) => `<button type="button" class="choice${k === cur ? ' on' : ''}" data-pick="${name}" data-v="${k}" aria-pressed="${k === cur}"><b>${esc(v[0])}</b><span>${esc(v[1])}</span></button>`).join('')}</div>`;
const STEPS = [
  {k: 'Board', q: 'Which board is the exam?', show: a => a.board,
   html: a => chips('board', BOARDS, a.board) + `<label class="f"><span>Not listed? Type it</span><input data-f="board" value="${esc(BOARDS.includes(a.board) ? '' : a.board)}" placeholder="e.g. Maharashtra HSC"></label>`,
   ok: a => a.board.trim() ? '' : 'Pick a board or type one.'},
  {k: 'Class', q: 'Which class or year?', show: a => a.cls,
   html: a => chips('cls', CLASSES[a.board] || ['IX', 'X', 'XI', 'XII'], a.cls) + `<label class="f"><span>Or type it</span><input data-f="cls" value="${esc(a.cls)}" placeholder="e.g. XII"></label>`,
   ok: a => a.cls.trim() ? '' : 'Pick or type the class.'},
  {k: 'Subject', q: 'Which subject?', show: a => a.subject,
   html: a => `<label class="f"><input data-f="subject" list="mk-subj" value="${esc(a.subject)}" placeholder="e.g. Economics" autocomplete="off"></label><datalist id="mk-subj">${SUBJECTS.map(s => `<option value="${esc(s)}">`).join('')}</datalist>`
     + chips('subject', SUBJECTS.slice(0, 10), a.subject)
     + (mkHave(a) ? `<p class="note">You already have ${esc(mkHave(a).subject)} for ${esc(a.board)} ${esc(a.cls)}. The new chapters will sit next to the ones you have.</p>` : ''),
   ok: a => a.subject.trim() ? '' : 'Type the subject.'},
  {k: 'Cover', q: 'What should it cover?', show: a => a.scope === 'all' ? 'The whole syllabus' : a.chapters.split('\n').filter(x => x.trim()).length + ' chapters',
   html: a => { const have = mkHave(a);
     return `<div class="choices two"><button type="button" class="choice${a.scope === 'all' ? ' on' : ''}" data-pick="scope" data-v="all"><b>The whole syllabus</b><span>Every unit and chapter, in syllabus order.</span></button><button type="button" class="choice${a.scope === 'some' ? ' on' : ''}" data-pick="scope" data-v="some"><b>Only some units or chapters</b><span>You list them below.</span></button></div>`
     + (a.scope === 'some' ? `<label class="f"><span>One unit, chapter or topic per line. Add sub-topics after a colon if you want only part of a chapter.</span><textarea data-f="chapters" rows="6" placeholder="Laws of Returns&#10;Cost and Revenue: only short-run costs&#10;Forms of Market">${esc(a.chapters)}</textarea></label>` : '')
     + (have && a.scope === 'all' ? `<label class="toggle"><input type="checkbox" data-c="skipHave" ${a.skipHave ? 'checked' : ''}><span><b>Skip what I already have</b><small>${have.chapters.map(c => esc(c.title)).join(', ')}</small></span></label>` : ''); },
   ok: a => a.scope === 'some' && !a.chapters.trim() ? 'List at least one chapter, or pick the whole syllabus.' : ''},
  {k: 'Depth', q: 'How far do you want to go?', show: a => GOALS[a.goal][0],
   html: a => choice('goal', GOALS, a.goal) + `<div class="frow"><label class="f"><span>Exam date (optional)</span><input type="date" data-f="exam" value="${esc(a.exam)}"></label><label class="f"><span>Past papers from which years? (optional)</span><input data-f="pyq" value="${esc(a.pyq)}" placeholder="e.g. 2015 to 2025"></label></div>`,
   ok: () => ''},
  {k: 'Voice', q: 'How should the lessons sound?', show: a => VOICES[a.voice][0],
   html: a => choice('voice', VOICES, a.voice) + `<label class="f"><span>Anything you always get wrong or want extra help with? (optional)</span><textarea data-f="weak" rows="3" placeholder="e.g. I mix up MC and AC, and I lose marks on diagram labels">${esc(a.weak)}</textarea></label>`,
   ok: () => ''},
  {k: 'Material', q: 'What can you attach for the AI?', show: a => { const n = MATS.filter(([k]) => a.mats[k]).length; return n ? n + ' kinds of file' : 'Nothing'; },
   html: a => `<p class="hint">More real material means fewer made-up facts. Tick what you'll attach to the chat. The module teaches only what the official syllabus lists. If you don't attach the syllabus, the AI looks it up, and asks you for it if it can't find it.</p><div class="checks">${MATS.map(([k, l]) => `<label class="check"><input type="checkbox" data-mat="${k}" ${a.mats[k] ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`,
   ok: () => ''},
  {k: 'AI', q: 'Which AI will you paste this into?', show: a => AIS[a.ai][0],
   html: a => `<p class="hint">zeroBloat doesn't write the module itself. It writes one long message for you, called a <b>prompt</b>, and an AI chatbot (like Claude or ChatGPT) reads it and builds the module. On the next screen you'll <b>copy</b> the prompt and <b>paste</b> it into the chatbot's message box. Copy puts the text on your clipboard (an invisible holding spot), and paste drops it wherever you click: press <kbd>Ctrl</kbd>+<kbd>V</kbd> on Windows, <kbd>⌘</kbd>+<kbd>V</kbd> on a Mac, or press and hold in the box and tap <b>Paste</b> on a phone. Then send it like any chat message and wait for the AI to finish.</p>` + choice('ai', AIS, a.ai), ok: () => ''},
];
function mkPrompt(a){
  const id = mkId(a), have = mkHave(a), g = GOALS[a.goal], mats = MATS.filter(([k]) => a.mats[k]).map(x => x[1].toLowerCase());
  const list = a.chapters.split('\n').map(x => x.trim()).filter(Boolean);
  const skill = String(embedded('zb-skill') || '').replace(/^---[\s\S]*?---\s*/, '').trim();
  const L = [];
  L.push('Build me a zeroBloat study module. This message has everything you need: my answers, how to hand the file back, and the full instructions for making a module (the zerobloat-module skill) at the end. Follow those instructions exactly. Where my answers below are more specific than the instructions, my answers win, except that nothing outside the syllabus goes in.', '');
  L.push('## My answers');
  L.push(`- Board: ${a.board.trim()}`, `- Class: ${a.cls.trim()}`, `- Subject: ${a.subject.trim()}`);
  L.push(a.scope === 'all' ? '- Cover: the whole syllabus, every chapter in syllabus order.' : '- Cover only these, in this order (each one is a unit, a chapter or a topic: find it in the syllabus and give it the level it has there):\n' + list.map(x => '  - ' + x).join('\n'));
  if (have && a.skipHave && a.scope === 'all') L.push(`- I already have these chapters in the app, so leave them out: ${have.chapters.map(c => c.title).join('; ')}.`);
  L.push(`- Depth: ${g[0].toLowerCase()}. ${g[1]}`);
  if (a.exam) L.push(`- My exam is on ${a.exam}. Fill in the module's \`exam\` field and put the highest-weight chapters first in \`priorities\`.`);
  if (a.pyq.trim()) L.push(`- Use past papers from ${a.pyq.trim()} where you have them.`);
  if (a.weak.trim()) L.push(`- Things I get wrong, so give them extra screens, traps and questions where the syllabus lists them: ${a.weak.trim()}`);
  L.push('', '## Only the syllabus');
  L.push('Rule zero in the instructions beats everything else in this message. Teach only what the official syllabus for this exact board, class and year lists, and stop where its wording stops ("meaning only", "in brief", named items).',
    '- My notes, textbooks, past papers, websites and books for other boards usually cover more than the syllabus. Use them to explain the listed points, and delete everything else they contain. No extra, "beyond the syllabus" or "good to know" parts, even marked optional.',
    '- Drop past paper questions on topics this syllabus does not list.',
    '- Cover every listed point in full. Depth means more on the listed points, never more topics.',
    '- If something I asked for above is not in the syllabus, tell me before you build it.',
    '- Before you hand it over, go through every screen, card, glossary term and question, find its syllabus line, and delete whatever has none. Then list, by name only, the topics you left out.');
  L.push('', '## Use exactly these values');
  L.push(`- "id": "${id}"`, `- "board": "${a.board.trim()}"`, `- "class": "${a.cls.trim()}"`, `- "subject": "${a.subject.trim()}"`, '- "version": "1.0.0"');
  L.push('zeroBloat merges modules with the same board, class and subject into one subject, so copy those three exactly.');
  L.push('', '## Levels');
  L.push('Every subject has four levels: Subject, Unit, Chapter, Lesson. A unit is one entry of the official syllabus with its marks, a chapter is one topic in it, and a lesson is one point learned in one sitting. The module is only the file. Follow "The levels" in the instructions, and put `unit` on every chapter, copied exactly from the unit names in the top-level `syllabus`.');
  if (have && have.units.some(u => !u.off)) L.push('I already have modules for this subject. Where one of these units comes up, use this exact name so the chapters land together: ' + have.units.filter(u => !u.off).map(u => `"${u.syl ? u.syl.unit || u.syl.title : [u.label, u.name].filter(Boolean).join(': ')}"`).join('; ') + '.');
  L.push('', '## Research first');
  L.push(`Before you plan, search the web (turn on web search or browsing if you have it) and download or open as much real material as you can find for ${a.board.trim()} ${a.cls.trim()} ${a.subject.trim()}: the current official syllabus, the latest specimen or sample paper, as many past papers as you can${a.pyq.trim() ? ` (${a.pyq.trim()})` : ''}, and their marking schemes or official answers.`,
    'Check that each one is proper before you use it: it comes from the board\'s official website or a well-known, trusted publisher; it is for this exact board, class, subject and year; and it is the real paper, not a guess, a "predicted paper" or a copy with changes. Throw away anything you can\'t check.',
    'Then, before you build anything, give me a short list of what you used (with links), the syllabus year, and anything you could not find or check. A question counts as a past paper question (PYQ) only if it came from a paper you checked or one I attached; this overrides rule 8 of the instructions. If you cannot use the web at all, say so in one line and carry on with my attachments. If you have no official syllabus from the web or from me, stop and ask me to paste it. Do not write one from memory.');
  L.push('', '## What I am giving you');
  L.push(mats.length ? `I have attached ${andList(mats)}. Read all of it before you plan. Questions from the papers I attached, or real papers you found and checked, are PYQs: label them with the exact paper and question number. Everything else you write is "Original".`
    : `I have not attached anything. Find the current official ${a.board.trim()} ${a.cls.trim()} ${a.subject.trim()} syllabus in the research step and use it as the scope. Tell me at the start which syllabus year you are using and anything you are unsure about. Only questions from real papers you found and checked count as PYQs; every other question's \`source\` starts with "Original".`);
  L.push('', '## Voice');
  if (a.voice === 'clean') L.push('Use the voice in rule 2 of the instructions: funny and classroom-clean.');
  if (a.voice === 'plain') L.push('Replace rule 2 of the instructions with this: plain, friendly and clear, with short sentences and no jokes. Everything else about definitions, mug answers and model answers stays as written. Ignore the "voice pass" in the workflow.');
  if (a.voice === 'genz') L.push('Replace rule 2 of the instructions with the rule below. Because of it, skip the language check at the end of the section 5 validator. Every other check stays.', '', String(embedded('zb-voice') || '').trim());
  L.push('', '## Answer positions');
  L.push('Spread the correct answers: in every MCQ, check, predict gate, faded step and chain slot, put the right option in a different position each time, roughly evenly across A, B, C and D. Do not default to the second option or make the first choice always right. Shuffle each set of options after writing it and set `answer` to the new index, moving `feedback` with the options. The validator rejects modules where one position holds more than 40% of the answers.');
  L.push('', '## Desmos (optional)');
  L.push('zeroBloat has Desmos built in. If a live graph would make something click (sliders on a family of curves, inequalities, regressions, transformations, or a question that is fastest to solve by graphing), you may use the `desmos` block or a question\'s `desmos` field described in the instructions. It is optional: only use it where it helps.');
  L.push('', '## Code that runs and 3D');
  L.push('zeroBloat can run Python (with NumPy, pandas, matplotlib, seaborn, SciPy, SymPy and scikit-learn) and Java inside a lesson, and it can draw 3D scenes. The instructions describe the `run` and `scene3d` blocks, and the `live` and `view3d` fields that put a button on any block or question.',
    '- If this subject has programs, data or methods worth trying by hand, let me run them: a `run` block with a gap or a bug to fix and tests that check it, or a "Run it live" button under an example that is already explained.',
    '- If an idea lives in space (vectors, planes, solids, fields, molecules, orbits), show it as a `scene3d` block, or put a "See it in 3D" button under the text or the solution. Every 3D scene needs a mission or a question, not only something to spin.',
    '- Leave both out where they would not teach anything. Run every program and test before you hand it over if you can; if you cannot, tell me which ones you did not run.');
  L.push('', '## Interactives');
  L.push('Make the interactives the best part of the module, and follow the `interactive` rules in the instructions exactly. Use the theme variables and the built-in zb kit, never fixed colours, so every widget matches whichever theme I switch to. Use a different kind of interaction where it fits the idea (hit a target, play through a process, guess then reveal, build the diagram, balance, compare, simulate, spot the mistake) instead of repeating one slider pattern. Each one starts with a mission and reacts as I play.');
  L.push('', '## How to hand it back');
  const parts = `Each part is one complete module in its own \`\`\`json code block (or its own file), and every part uses the SAME "id": "${id}", the same board, class, subject and version, and adds "part": 1, "part": 2 and so on. Part 1 has the top-level \`syllabus\` (whole subject), \`priorities\`, \`exam\`, \`about\` and \`glossary\` plus the first chapter; every later part has one more chapter (with its own glossary terms if it adds any). zeroBloat joins parts with the same id into one module by itself, so don't repeat chapters and don't ask me to combine anything. Run the section 5 checks on each part. At the end of each part, write "Part N of M done. Say next for part N+1." and wait for me to say "next".`;
  if (a.ai === 'claude') L.push('Build the module with a Python script as the instructions describe, run the section 5 validator, fix everything it reports, and give me the finished `' + id + '.zbmod.json` as a file I can download. Do not paste the JSON into the chat.', '', 'If the module is too big for one file, send it in parts instead. ' + parts);
  else if (a.ai === 'chatgpt') L.push('Send the module in parts, one chapter per part, so nothing gets cut off. If you can run Python, make each part a downloadable file named `' + id + '.partN.zbmod.json` and give me the link; if links don\'t work, put the part in a code block instead.', '', parts);
  else if (a.ai === 'gemini') L.push('Send the module in parts, one chapter per part, each as text in a code block (do not use Canvas or a document, just the chat). Keep every part complete: never stop in the middle of a block.', '', parts);
  else L.push('If you can create files, give me `' + id + '.zbmod.json` as a downloadable file. If you cannot, or it is too big for one reply, send it in parts.', '', parts);
  L.push('If you run out of room mid-way, stop at the end of a chapter and say so. Never cut a chapter or a question in half.');
  L.push('', '# Instructions for making a zeroBloat module (the zerobloat-module skill)', '', skill);
  return L.join('\n');
}
function mkSteps(a){
  const n = STEPS.length;
  return `<ol class="mk-steps">${STEPS.map((s, i) => `<li class="${i === MK.step ? 'on' : i < MK.step ? 'done' : ''}"><button type="button" data-go="${i}" ${i > MK.step ? 'disabled' : ''}><span class="n">${i < MK.step ? '✓' : i + 1}</span><span class="k">${s.k}</span>${i < MK.step && s.show(a) ? `<span class="v">${esc(s.show(a))}</span>` : ''}</button></li>`).join('')}<li class="${MK.step === n ? 'on' : ''}"><button type="button" data-go="${n}" ${MK.step < n ? 'disabled' : ''}><span class="n">★</span><span class="k">Your prompt</span></button></li></ol>`;
}
function mkResult(a){
  const p = mkPrompt(a), id = mkId(a), mats = MATS.filter(([k]) => a.mats[k]).length;
  const where = {claude: 'Open claude.ai and start a new chat. If web search or file creation is off in its settings, turn them on.', chatgpt: 'Open chatgpt.com and start a new chat. If you can pick a model, pick one that can search the web.', gemini: 'Open gemini.google.com and start a new chat.', other: 'Open your AI and start a new chat.'}[a.ai];
  const inParts = a.ai !== 'claude';
  return `<div class="mk-done"><h2>Your prompt is ready</h2>
    <p class="muted">It has your answers and the full module-making instructions built in, about ${Math.round(p.length / 1000)}k characters. You don't need to download or set up anything else.</p>
    <ol class="mk-how">
      <li><b>${esc(where)}</b></li>
      <li><b>${mats ? 'Attach the files you ticked' : 'Optional: attach any notes or papers'}</b><span>${mats ? andList(MATS.filter(([k]) => a.mats[k]).map((x, i) => i ? x[1].toLowerCase() : x[1])) + '.' : 'Past papers make the questions far better, but it works without them.'}</span></li>
      <li><b>Paste the prompt and send it</b><span>Click <b>Copy prompt</b> below. Then click inside the AI's message box (where you'd normally type) and paste: <kbd>Ctrl</kbd>+<kbd>V</kbd> on Windows, <kbd>⌘</kbd>+<kbd>V</kbd> on a Mac, or press and hold and tap <b>Paste</b> on a phone. The whole prompt appears in the box. Press Enter or the send arrow. If the box turns the long text into an attachment, that's fine. If copying doesn't work, download it as a text file and attach that file to the chat instead.</span><div class="row"><button class="btn pri" data-mk="copy">Copy prompt</button><button class="btn" data-mk="dl">Download as a text file</button></div></li>
      <li><b>Bring the module back here</b><span>${inParts ? `The AI first looks up the syllabus and past papers, then sends the module in parts, one chapter at a time. For each part: if it's a file, download it and click <b>Add the file</b>; if it's a box of code text, click the box's <b>Copy</b> button (or select all of it and copy), paste it below and click <b>Add this part</b>. Then type <b>next</b> in the AI chat and send it. zeroBloat joins the parts into one subject by itself, so you never have to combine anything.` : `The AI first looks up the syllabus and past papers, then builds the module. This can take a while. When it's done it gives you a file called <code>${esc(id)}.zbmod.json</code>: download it, click <b>Add the file</b> and pick it. If it sends parts or a box of code text instead, copy each one, paste it below and click <b>Add this part</b>.`} If the AI stops in the middle, type <b>continue</b> and send.</span>
        <div class="row"><button class="btn" data-act="import">＋ Add the file</button></div>
        <label class="f"><span>Paste a part here</span><textarea id="mk-paste" rows="4" placeholder='{ "id": "${esc(id)}", ...'></textarea></label><div class="row"><button class="btn" data-mk="paste">Add this part</button><span class="small muted" id="mk-pasted">${MK.parts ? MK.parts + (MK.parts === 1 ? ' part' : ' parts') + ' added. Paste the next one when the AI sends it.' : ''}</span></div></li>
    </ol>
    <details class="mk-peek"><summary>Read the prompt</summary><textarea id="mk-prompt" rows="14" readonly>${esc(p)}</textarea></details>
    <details class="mk-peek"><summary>For people who already use skills</summary><p class="small muted">The same instructions as separate files: add SKILL.md as a skill in Claude, and give the AI the example to copy.</p><div class="row"><button class="btn sm" data-dl="skill">SKILL.md</button><button class="btn sm" data-dl="example">Example module</button><button class="btn sm" data-dl="format">MODULE_FORMAT.md</button></div></details>
    <div class="row" style="margin-top:22px"><button class="btn ghost" data-go="${STEPS.length - 1}">◂ Change an answer</button><span class="spacer"></span><button class="btn ghost" data-mk="reset">Start a new module</button></div></div>`;
}
function pastedJSON(t){
  t = String(t || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  const i = t.search(/[{[]/), j = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  return i >= 0 && j > i ? t.slice(i, j + 1) : t;
}
function viewMake(){
  crumbs([['Library','#/'],['Make a module']]);
  if (!MK.a) MK.a = Object.assign(blankMaker(), prefs.maker || {});
  const a = MK.a, n = STEPS.length, s = STEPS[MK.step];
  app().innerHTML = `<div class="maker"><header class="mk-h"><h1>Make a module</h1><p class="lead">Answer ${n} quick questions. zeroBloat turns them into one prompt for any AI, with the module-making rules already inside.</p></header>
    <div class="mk-grid">${mkSteps(a)}<section class="mk-card" aria-live="polite">${MK.step < n ? `<div class="mk-q"><span class="mk-n">Question ${MK.step + 1} of ${n}</span><h2>${esc(s.q)}</h2>${s.html(a)}<p class="mk-err" id="mk-err"></p>
      <div class="row mk-nav">${MK.step ? '<button type="button" class="btn ghost" data-mk="back">◂ Back</button>' : ''}<span class="spacer"></span><button type="button" class="btn pri" data-mk="next">${MK.step === n - 1 ? 'Write my prompt' : 'Next'} ▸</button></div></div>` : mkResult(a)}</section></div></div>`;
  const go = i => { MK.step = Math.max(0, Math.min(n, i)); mkSave(); viewMake(); const f = $('.mk-card input:not([type=checkbox]):not([type=date]),.mk-card textarea'); if (f && MK.step < n && !f.value) f.focus(); };
  const next = () => { const e = s && s.ok(a); if (e) { $('#mk-err').textContent = e; return; } go(MK.step + 1); };
  app().oninput = e => { const f = e.target.dataset.f; if (f) { a[f] = e.target.value; mkSave(); if (f === 'board' || f === 'subject' || f === 'cls') $$('[data-pick=' + f + ']').forEach(b => b.classList.toggle('on', slug(b.dataset.v) === slug(a[f]))); } };
  app().onchange = e => { const t = e.target; if (t.dataset.c) { a[t.dataset.c] = t.checked; mkSave(); } if (t.dataset.mat) { a.mats[t.dataset.mat] = t.checked; mkSave(); } };
  app().onkeydown = e => { if (e.key === 'Enter' && MK.step < n && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); next(); } };
  app().onclick = async e => {
    const pk = e.target.closest('[data-pick]');
    if (pk) { const k = pk.dataset.pick; a[k] = pk.dataset.v; if (k === 'board' && CLASSES[a.board] && !CLASSES[a.board].includes(a.cls)) a.cls = ''; mkSave();
      if (['board', 'cls', 'ai'].includes(k)) return go(MK.step + 1);      // a single-tap answer moves straight on
      return viewMake(); }
    const g = e.target.closest('[data-go]'); if (g && !g.disabled) return go(+g.dataset.go);
    const d = e.target.closest('[data-dl]');
    if (d) { const k = d.dataset.dl; if (k === 'skill') download('SKILL.md', embedded('zb-skill')); if (k === 'format') download('MODULE_FORMAT.md', embedded('zb-format')); if (k === 'example') download('example-demand-supply.zbmod.json', embedded('zb-example')); }
    const b = e.target.closest('[data-mk]'); if (!b) return;
    const act = b.dataset.mk;
    if (act === 'next') next();
    if (act === 'back') go(MK.step - 1);
    if (act === 'reset' && confirm('Clear your answers and start again?')) { MK.a = blankMaker(); go(0); }
    if (act === 'copy') { const t = mkPrompt(a); try { await navigator.clipboard.writeText(t); toast('Prompt copied. Paste it into ' + AIS[a.ai][0] + '.'); } catch(err) { const x = $('#mk-prompt'); x.closest('details').open = true; x.select(); document.execCommand('copy'); toast('Prompt copied.'); } }
    if (act === 'dl') download('zerobloat-prompt-' + mkId(a) + '.txt', mkPrompt(a));
    if (act === 'paste') { const t = $('#mk-paste').value; if (!t.trim()) return toast('Paste the part first.'); await importText(pastedJSON(t), 'The pasted text'); MK.parts = (MK.parts || 0) + 1; const box = $('#mk-paste'), note = $('#mk-pasted'); if (box) box.value = ''; if (note) note.textContent = MK.parts + (MK.parts === 1 ? ' part' : ' parts') + ' added. Paste the next one when the AI sends it.'; }
  };
}
