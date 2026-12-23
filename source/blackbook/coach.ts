// zeroBloat's door to Blackbook's AI coach. SWITCHED OFF: nothing in the app calls this yet, there is no
// screen for it, and with AI_ENABLED false no request can leave the browser, whatever the caller passes.
// Blackbook ran this on a local server with SQLite; here the caller hands over the data instead.
//
// To turn it on later: set AI_ENABLED to true, run the build, give the person a place to enter their key and
// a preview of what gets sent, and pass `key` in. Only ids, counts and skill names are sent unless the
// caller also passes `questions` (question text), which needs the person's yes first.
import { AI_MODEL } from './src/config/aiConfig';
import { buildInsights, COACH_MAX, readReportReply, REPORT_SCHEMA, reportPrompt, ruleCoach, ruleNextWeek, ruleReport, type InsightInputs } from './src/services/ai/insights';
import {
  buildCandidates, buildWeakDrillPrompt, enforceConstraints, rankWeakSkills, readWeakDrillReply, ruleBasedGroups, ruleBasedOrder, WEAK_DRILL_SCHEMA,
} from './src/services/ai/weakDrill';
import { chat, requestBody, type ChatRequest } from './server/ai/groqClient';
import type { AiFailure, WeakDrillGroup } from './src/types/ai';
import type { BrowseRow } from './src/types/browse';
import type { MistakeReason } from './src/types/mistakes';
import type { Question, Section } from './src/types/sat';
import type { StoredAttempt } from './src/types/session';

export const AI_ENABLED = false;

export interface CoachDeps {
  key?: string | null;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Tests only: run the online path with a fake `fetch` while the app's switch stays off. */
  test?: boolean;
}

export interface WeakDrillInput {
  /** `active` here means "allowed in this drill", so the caller applies the Bluebook-questions switch. */
  rows: readonly BrowseRow[];
  attempts: readonly StoredAttempt[];
  section: Section | 'both';
  size: number;
  bands?: ReadonlyMap<string, number | null>;
  reasonsBySkill?: ReadonlyMap<string, Partial<Record<MistakeReason, number>>>;
  paceBySkill?: ReadonlyMap<string, number>;
  /** Question text. Leave out unless the person agreed to send it. */
  questions?: ReadonlyMap<string, Question> | null;
}

const request = (system: string, user: string, schemaName: string, schema: Record<string, unknown>): ChatRequest => ({ model: AI_MODEL, system, user, schemaName, schema });

async function ask(d: CoachDeps, r: ChatRequest): Promise<{ ok: true; json: unknown } | { ok: false; failure: AiFailure }> {
  if (!AI_ENABLED && !(d.test && d.fetch)) return { ok: false, failure: 'off' };
  if (!d.key) return { ok: false, failure: 'no_key' };
  return chat(d.key, r, { fetch: d.fetch ?? fetch.bind(globalThis), sleep: d.sleep });
}

function drillParts(i: WeakDrillInput) {
  const skills = rankWeakSkills(i.attempts, new Map(i.rows.map((r) => [r.id, r])), i.section);
  const candidates = buildCandidates(i.rows, skills, i.bands ?? new Map());
  const size = Math.max(1, Math.min(60, Math.round(i.size)));
  const prompt = buildWeakDrillPrompt({ candidates, skills, reasonsBySkill: i.reasonsBySkill ?? new Map(), paceBySkill: i.paceBySkill ?? new Map(), questions: i.questions ?? null, size });
  return { skills, candidates, size, prompt };
}

/** Exactly what would be sent, for a "show me first" screen. */
export function previewWeakDrill(i: WeakDrillInput): Record<string, unknown> {
  const { prompt } = drillParts(i);
  return requestBody(request(prompt.system, prompt.user, 'weak_drill', WEAK_DRILL_SCHEMA));
}

/** A drill on the weakest skills. The model may only pick from the questions code offers; a poor reply is thrown away. */
export async function weakDrill(i: WeakDrillInput, d: CoachDeps = {}): Promise<{ origin: 'ai' | 'rule'; fallbackReason: AiFailure | null; ids: string[]; groups: WeakDrillGroup[] }> {
  const { skills, candidates, size, prompt } = drillParts(i);
  const order = ruleBasedOrder(candidates);
  const byRule = (fallbackReason: AiFailure | null) => {
    const { ids } = enforceConstraints([], candidates, size, order);
    return { origin: 'rule' as const, fallbackReason, ids, groups: ruleBasedGroups(ids, candidates, skills) };
  };
  if (candidates.length === 0) return byRule(null);
  const r = await ask(d, request(prompt.system, prompt.user, 'weak_drill', WEAK_DRILL_SCHEMA));
  if (!r.ok) return byRule(r.failure);
  const reply = readWeakDrillReply(r.json, prompt.aliases);
  const picked = reply ? enforceConstraints(reply.order, candidates, size, order) : null;
  if (!reply || !picked || picked.keptFromProposal < Math.ceil(Math.min(size, candidates.length) / 2)) return byRule('invalid_reply');
  const kept = new Set(picked.ids);
  const groups = reply.groups.map((g) => ({ ...g, questionIds: g.questionIds.filter((id) => kept.has(id)) })).filter((g) => g.questionIds.length > 0);
  const grouped = new Set(groups.flatMap((g) => g.questionIds));
  const extra = picked.ids.filter((id) => !grouped.has(id));
  if (extra.length > 0) groups.push({ label: 'Added by the rules', reason: 'filled in to keep the mix of skills and difficulty', questionIds: extra });
  return { origin: 'ai', fallbackReason: null, ids: picked.ids, groups };
}

/** The written report. Code supplies every number; a sentence with a number that isn't in the facts is dropped. */
export async function report(i: InsightInputs, d: CoachDeps = {}) {
  const insights = buildInsights(i);
  const byRule = (fallbackReason: AiFailure | null) => ({ origin: 'rule' as const, fallbackReason, lines: ruleReport(insights), top: ruleCoach(insights), nextWeek: ruleNextWeek(insights) });
  if (insights.length === 0) return byRule(null);
  const p = reportPrompt(insights, i.period);
  const r = await ask(d, request(p.system, p.user, 'report', REPORT_SCHEMA));
  if (!r.ok) return byRule(r.failure);
  const read = readReportReply(r.json, insights);
  if (!read) return byRule('invalid_reply');
  return { origin: 'ai' as const, fallbackReason: null, lines: read.lines, top: read.lines.slice(0, COACH_MAX), nextWeek: read.nextWeek ?? ruleNextWeek(insights) };
}
