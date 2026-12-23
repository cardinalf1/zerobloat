// node source/blackbook/coach.test.mjs   : the coach stays off, and its logic still works against a fake Groq
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
let calls = 0;
globalThis.fetch = async () => { calls++; throw new Error('no network'); };
const C = new Function(readFileSync(new URL('../assets/bb-coach.js', import.meta.url), 'utf8') + ';return BBCoach')();
const rows = [], attempts = [];
for (const [skill, right] of [['LIN', 1], ['WIC', 3]]) for (let i = 0; i < 20; i++) {
  rows.push({ id: skill + i, displayId: '', section: skill === 'LIN' ? 'math' : 'rw', domainCode: 'D', domain: 'D', skillCode: skill, skill, difficulty: 'EMH'[i % 3], format: 'mcq', source: 'bank', active: true, status: i < 4 ? 'done' : 'unseen', examShown: false, attempts: i < 4 ? 1 : 0, lastResult: null, flagged: false });
  if (i < 4) attempts.push({ questionId: skill + i, correct: i < right, timeMs: 60000 });
}
const input = { rows, attempts, section: 'both', size: 10 };
let r = await C.weakDrill(input, { key: 'gsk_test' });
assert.equal(C.AI_ENABLED, false); assert.equal(r.origin, 'rule'); assert.equal(r.fallbackReason, 'off'); assert.equal(r.ids.length, 10); assert.equal(calls, 0);
let sent;
const groq = (reply) => async (url, o) => { sent = { url, ...o, body: JSON.parse(o.body) }; return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply(JSON.parse(sent.body.messages[1].content))) } }] })); };
const good = (u) => ({ groups: [{ label: 'A', reason: 'why', aliases: u.candidates.filter((_, i) => i % 3 === 0).slice(0, 10).map((c) => c.alias) }] });
r = await C.weakDrill(input, { key: 'gsk_test', fetch: groq(good), test: true });
assert.equal(r.origin, 'ai', r.fallbackReason); assert.equal(r.ids.length, 10);
assert.ok(!JSON.stringify(sent.body).includes('LIN0'), 'question ids are never sent');
r = await C.weakDrill(input, { key: 'gsk_test', fetch: groq(() => ({ nope: 1 })), test: true });
assert.equal(r.fallbackReason, 'invalid_reply');
r = await C.weakDrill(input, { test: true, fetch: groq(good) });
assert.equal(r.fallbackReason, 'no_key'); assert.equal(calls, 0);
console.log('coach ok');
