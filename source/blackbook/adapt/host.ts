// What zeroBloat hands to the test room. The room runs in its own frame; the app sets window.BBHOST first.
import type { QuestionStatus } from '../src/types/browse';
import type { Question } from '../src/types/sat';
import type { SessionRecord, StoredAttempt } from '../src/types/session';
import type { TestKind, TestReport } from '../src/types/test';

export interface RoomHost {
  open: { kind: TestKind; allowRepeats: boolean } | { testId: string };
  /** Ids, section, domain, skill, difficulty; `active` means "may be used in this test". No text. */
  facets(): Question[];
  question(id: string): Question | undefined;
  status(): QuestionStatus[];
  /** What was saved before: the test record, its modules and their answers. */
  load(): { sessions: SessionRecord[]; attempts: StoredAttempt[] };
  save(session: SessionRecord, attempts: readonly StoredAttempt[]): Promise<void>;
  /** The Desmos script, or null when this person has none. hasDesmos says whether there is any calculator at all. */
  hasDesmos: boolean;
  desmos(): Promise<string | null>;
  /** zeroBloat's own graphing calculator, for people without Desmos. */
  calculator(el: HTMLElement, mode: 'graphing' | 'scientific', saved: unknown): { getState(): unknown; resize(): void; destroy(): void };
  tools: { get(): Record<string, never>; set(patch: Record<string, unknown>): void };
  finished(report: TestReport): void;
  leave(): void;
}
export const host = (): RoomHost => (window as unknown as { BBHOST: RoomHost }).BBHOST;
