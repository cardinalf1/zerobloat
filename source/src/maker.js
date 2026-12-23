/* ---------- make-a-module: a short questionnaire that writes one complete prompt ----------
   The answers, the whole zerobloat-module skill and the hand-back instructions go into one block of text,
   so the student never has to know what a "skill" is. All they add is their own papers or notes, if any. */
const MK = {step: 0, a: null};
const BOARDS = ['ISC', 'ICSE', 'CBSE', 'IB', 'IGCSE', 'A-Level', 'AP', 'State board'];
const CLASSES = {ISC: ['XI', 'XII'], ICSE: ['IX', 'X'], CBSE: ['IX', 'X', 'XI', 'XII'], IB: ['MYP 4', 'MYP 5', 'DP Year 1', 'DP Year 2'], IGCSE: ['Year 10', 'Year 11'], 'A-Level': ['AS', 'A2'], AP: ['Grade 11', 'Grade 12'], 'State board': ['IX', 'X', 'XI', 'XII']};
const SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Economics', 'Accounts', 'Business Studies', 'Commerce', 'Computer Science', 'Artificial Intelligence', 'History', 'Geography', 'Political Science', 'Psychology', 'Sociology', 'English Literature', 'English Language'];
const GOALS = {pass: ['Pass comfortably', 'Every syllabus point, the common question types, about 20 questions per chapter.', 20],
               score: ['Score high', 'Every syllabus point in depth, every question type, about 40 questions per chapter.', 40],
               top: ['Go for full marks', 'Everything, plus the tricky and rare question types, about 60 questions per chapter.', 60]};
const VOICES = {clean: ['Funny, classroom-clean', 'Jokes that carry the idea. Good for sharing with a class.'],
                genz: ['Make it funny', 'Gen Z texting energy that roasts the mistake, not you. Definitions stay in exam wording.'],
                plain: ['Plain and serious', 'Clear and friendly, no jokes.']};
if (!String(embedded('zb-voice') || '').trim()) delete VOICES.genz;   // the clean build ships without that voice
const MATS = [['syllabus', 'The official syllabus'], ['papers', 'Past papers or specimen papers'], ['schemes', 'Marking schemes or examiner reports'], ['notes', 'My notes or the textbook chapters']];
const AIS = {claude: ['Claude', 'Best at this. It writes the file for you.'], chatgpt: ['ChatGPT', 'Works when it can run Python and make files.'], gemini: ['Gemini', 'Works, but may send the module in parts.'], other: ['Something else', 'Any chat AI that can read files.']};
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
     return `<div class="choices two"><button type="button" class="choice${a.scope === 'all' ? ' on' : ''}" data-pick="scope" data-v="all"><b>The whole syllabus</b><span>Every chapter, in syllabus order.</span></button><button type="button" class="choice${a.scope === 'some' ? ' on' : ''}" data-pick="scope" data-v="some"><b>Only some chapters</b><span>You list them below.</span></button></div>`
     + (a.scope === 'some' ? `<label class="f"><span>One chapter or topic per line. Add sub-topics after a colon if you want only part of a chapter.</span><textarea data-f="chapters" rows="6" placeholder="Laws of Returns&#10;Cost and Revenue: only short-run costs&#10;Forms of Market">${esc(a.chapters)}</textarea></label>` : '')
     + (have && a.scope === 'all' ? `<label class="toggle"><input type="checkbox" data-c="skipHave" ${a.skipHave ? 'checked' : ''}><span><b>Skip what I already have</b><small>${have.chapters.map(c => esc(c.title)).join(', ')}</small></span></label>` : ''); },
   ok: a => a.scope === 'some' && !a.chapters.trim() ? 'List at least one chapter, or pick the whole syllabus.' : ''},
  {k: 'Depth', q: 'How far do you want to go?', show: a => GOALS[a.goal][0],
   html: a => choice('goal', GOALS, a.goal) + `<div class="frow"><label class="f"><span>Exam date (optional)</span><input type="date" data-f="exam" value="${esc(a.exam)}"></label><label class="f"><span>Past papers from which years? (optional)</span><input data-f="pyq" value="${esc(a.pyq)}" placeholder="e.g. 2015 to 2025"></label></div>`,
   ok: () => ''},
  {k: 'Voice', q: 'How should the lessons sound?', show: a => VOICES[a.voice][0],
   html: a => choice('voice', VOICES, a.voice) + `<label class="f"><span>Anything you always get wrong or want extra help with? (optional)</span><textarea data-f="weak" rows="3" placeholder="e.g. I mix up MC and AC, and I lose marks on diagram labels">${esc(a.weak)}</textarea></label>`,
   ok: () => ''},
  {k: 'Material', q: 'What can you attach for the AI?', show: a => { const n = MATS.filter(([k]) => a.mats[k]).length; return n ? n + ' kinds of file' : 'Nothing'; },
   html: a => `<p class="hint">More real material means fewer made-up facts. Tick what you'll attach to the chat. If you tick nothing, the AI works from what it knows and marks every question as its own.</p><div class="checks">${MATS.map(([k, l]) => `<label class="check"><input type="checkbox" data-mat="${k}" ${a.mats[k] ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`,
   ok: () => ''},
  {k: 'AI', q: 'Which AI will you paste this into?', show: a => AIS[a.ai][0],
   html: a => choice('ai', AIS, a.ai), ok: () => ''},
];
function mkPrompt(a){
  const id = mkId(a), have = mkHave(a), g = GOALS[a.goal], mats = MATS.filter(([k]) => a.mats[k]).map(x => x[1].toLowerCase());
  const list = a.chapters.split('\n').map(x => x.trim()).filter(Boolean);
  const skill = String(embedded('zb-skill') || '').replace(/^---[\s\S]*?---\s*/, '').trim();
  const L = [];
  L.push('Build me a zeroBloat study module. This message has everything you need: my answers, how to hand the file back, and the full instructions for making a module (the zerobloat-module skill) at the end. Follow those instructions exactly. Where my answers below are more specific than the instructions, my answers win.', '');
  L.push('## My answers');
  L.push(`- Board: ${a.board.trim()}`, `- Class: ${a.cls.trim()}`, `- Subject: ${a.subject.trim()}`);
  L.push(a.scope === 'all' ? '- Cover: the whole syllabus, every chapter in syllabus order.' : '- Cover only these chapters, in this order:\n' + list.map(x => '  - ' + x).join('\n'));
  if (have && a.skipHave && a.scope === 'all') L.push(`- I already have these chapters in the app, so leave them out: ${have.chapters.map(c => c.title).join('; ')}.`);
  L.push(`- Depth: ${g[0].toLowerCase()}. ${g[1]}`);
  if (a.exam) L.push(`- My exam is on ${a.exam}. Fill in the module's \`exam\` field and put the highest-weight chapters first in \`priorities\`.`);
  if (a.pyq.trim()) L.push(`- Use past papers from ${a.pyq.trim()} where you have them.`);
  if (a.weak.trim()) L.push(`- Things I get wrong, so give them extra screens, traps and questions: ${a.weak.trim()}`);
  L.push('', '## Use exactly these values');
  L.push(`- "id": "${id}"`, `- "board": "${a.board.trim()}"`, `- "class": "${a.cls.trim()}"`, `- "subject": "${a.subject.trim()}"`, '- "version": "1.0.0"');
  L.push('zeroBloat merges modules with the same board, class and subject into one subject, so copy those three exactly.');
  L.push('', '## What I am giving you');
  L.push(mats.length ? `I have attached ${andList(mats)}. Read all of it before you plan. Questions from the papers I attached are PYQs: label them with the exact paper and question number. Everything else you write is "Original".`
    : `I have not attached anything. Work from your own knowledge of the current official ${a.board.trim()} ${a.cls.trim()} ${a.subject.trim()} syllabus. Tell me at the start which syllabus year you are using and anything you are unsure about. Since I gave you no papers, every question's \`source\` starts with "Original", and do not claim any question is from a past paper.`);
  L.push('', '## Voice');
  if (a.voice === 'clean') L.push('Use the voice in rule 2 of the instructions: funny and classroom-clean.');
  if (a.voice === 'plain') L.push('Replace rule 2 of the instructions with this: plain, friendly and clear, with short sentences and no jokes. Everything else about definitions, mug answers and model answers stays as written. Ignore the "voice pass" in the workflow.');
  if (a.voice === 'genz') L.push('Replace rule 2 of the instructions with the rule below. Because of it, skip the language check at the end of the section 5 validator. Every other check stays.', '', String(embedded('zb-voice') || '').trim());
  L.push('', '## Answer positions');
  L.push('Spread the correct answers: in every MCQ, check, predict gate, faded step and chain slot, put the right option in a different position each time, roughly evenly across A, B, C and D. Do not default to the second option or make the first choice always right. Shuffle each set of options after writing it and set `answer` to the new index, moving `feedback` with the options. The validator rejects modules where one position holds more than 40% of the answers.');
  L.push('', '## Desmos (optional)');
  L.push('zeroBloat has Desmos built in. If a live graph would make something click (sliders on a family of curves, inequalities, regressions, transformations, or a question that is fastest to solve by graphing), you may use the `desmos` block or a question\'s `desmos` field described in the instructions. It is optional: only use it where it helps.');
  L.push('', '## How to hand it back');
  if (a.ai === 'claude') L.push('Build the module with a Python script as the instructions describe, run the section 5 validator, fix everything it reports, and give me the finished `' + id + '.zbmod.json` as a file I can download. Do not paste the JSON into the chat.');
  else if (a.ai === 'chatgpt') L.push('Use Python to build the module, run the section 5 validator, fix everything it reports, and give me a download link to `' + id + '.zbmod.json`. Do not paste the JSON into the chat.');
  else L.push('If you can create files, give me `' + id + '.zbmod.json` as a downloadable file.');
  L.push(`If you cannot create files, or the module is too big for one reply, send it in parts instead: one chapter per reply, each as one complete module in a single \`\`\`json code block. Each part keeps the same board, class and subject, uses the id "${id}-<chapter id>" and version "1.0.0", and puts the whole-subject \`syllabus\` only in the first part. After each part, stop and wait for me to say "next". I will paste each part into zeroBloat.`);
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
  const where = {claude: 'Open claude.ai, start a new chat, and check that file creation is turned on in its settings.', chatgpt: 'Open ChatGPT and start a new chat with a model that can run code and make files.', gemini: 'Open Gemini and start a new chat.', other: 'Open your AI and start a new chat.'}[a.ai];
  return `<div class="mk-done"><h2>Your prompt is ready</h2>
    <p class="muted">It has your answers and the full module-making instructions built in, about ${Math.round(p.length / 1000)}k characters. You don't need to download or set up anything else.</p>
    <ol class="mk-how">
      <li><b>${esc(where)}</b></li>
      <li><b>${mats ? 'Attach the files you ticked' : 'Optional: attach any notes or papers'}</b><span>${mats ? andList(MATS.filter(([k]) => a.mats[k]).map((x, i) => i ? x[1].toLowerCase() : x[1])) + '.' : 'Past papers make the questions far better, but it works without them.'}</span></li>
      <li><b>Paste the prompt and send it</b><span>If the chat box turns it into an attachment, that's fine.</span><div class="row"><button class="btn pri" data-mk="copy">Copy prompt</button><button class="btn" data-mk="dl">Download as a text file</button></div></li>
      <li><b>Bring the module back here</b><span>Add the <code>${esc(id)}.zbmod.json</code> file it gives you, or paste the JSON it sends.</span>
        <div class="row"><button class="btn" data-act="import">＋ Add the file</button></div>
        <label class="f"><span>Or paste the AI's JSON here, one part at a time</span><textarea id="mk-paste" rows="4" placeholder='{ "id": "${esc(id)}", ...'></textarea></label><div class="row"><button class="btn" data-mk="paste">Add pasted module</button><span class="small muted" id="mk-pasted"></span></div></li>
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
    if (act === 'paste') { const t = $('#mk-paste').value; if (!t.trim()) return toast('Paste the JSON first.'); await importText(pastedJSON(t), 'The pasted text'); }
  };
}
