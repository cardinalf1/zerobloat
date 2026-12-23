// Stands in for src/services/storage: the same stores, kept in zeroBloat's progress instead of a local server.
import { MemoryAttemptStore } from '../src/services/storage/attemptsMemory';
import type { AttemptStore } from '../src/services/storage/attemptTypes';
import type { QuestionStore } from '../src/services/storage/types';
import type { SessionRecord, StoredAttempt } from '../src/types/session';
import { host } from './host';

class HostAttemptStore extends MemoryAttemptStore {
  private ready: Promise<void> | null = null;
  private boot(): Promise<void> {
    this.ready ??= (async () => {
      const { sessions, attempts } = host().load();
      for (const s of sessions) await super.saveSession(s, attempts.filter((a) => a.sessionId === s.id));
    })();
    return this.ready;
  }
  override async saveSession(session: SessionRecord, attempts: readonly StoredAttempt[] = []): Promise<void> {
    await this.boot();
    await super.saveSession(session, attempts);
    await host().save(session, attempts);
  }
  override async getSession(id: string) { await this.boot(); return super.getSession(id); }
  override async listSessions(f?: Parameters<AttemptStore['listSessions']>[0]) { await this.boot(); return super.listSessions(f); }
  override async listAttempts(id?: string) { await this.boot(); return super.listAttempts(id); }
  override async questionStatus() { return host().status(); }
}

export const attemptStore: AttemptStore = new HostAttemptStore();
export const questionStore: QuestionStore = {
  count: async () => host().facets().length,
  get: async (id) => host().question(id),
  query: async () => host().facets(),
  getMeta: async () => ({ fetchedAt: '', importedAt: 'zerobloat', count: host().facets().length, skippedCount: 0 }),
  clear: async () => undefined,
};
export const calculatorKeyStore = { status: async () => ({ hasKey: host().hasDesmos }) };
/** Zoom and the split between passage and question, kept in zeroBloat's own preferences. */
export const preferencesStore = {
  get: async () => ({ toolPreferences: host().tools.get() }),
  update: async (p: { toolPreferences?: Record<string, unknown> }) => { host().tools.set(p.toolPreferences ?? {}); return {}; },
};
