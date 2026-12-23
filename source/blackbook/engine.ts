// The small part of Blackbook's test engine zeroBloat needs outside the room: can a test be built, and how many are left.
import { buildRows } from './src/services/browse/filter';
import { STRICT_POLICY } from './src/services/eligibility/eligibility';
import { poolHealth } from './src/services/test/pool';
import { preflightTest } from './src/services/test/preflight';
import type { QuestionStatus } from './src/types/browse';
import type { Question } from './src/types/sat';
import type { TestKind } from './src/types/test';

export { EXAM_MODULES } from './src/config/examConfig';
export function check(facets: readonly Question[], status: readonly QuestionStatus[], kinds: readonly TestKind[]) {
  const rows = buildRows(facets, status);
  return { left: poolHealth(rows, STRICT_POLICY), kinds: Object.fromEntries(kinds.map((k) => [k, preflightTest(rows, k)])) };
}
