// The test room zeroBloat opens in a frame of its own: Blackbook's modules, break and routing, without its
// setup and results screens (zeroBloat draws those). Follows src/components/test/TestFlow.tsx in Blackbook.
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { host } from './adapt/host';
import { BreakScreen } from './src/components/test/BreakScreen';
import { ModuleReady } from './src/components/test/ModuleReady';
import { TestRoomPlay } from './src/components/testroom/TestRoom';
import { EXAM_MODULES } from './src/config/examConfig';
import { breakRemainingMs, currentSlot, currentStep } from './src/services/test/flow';
import { moduleTitle } from './src/services/test/report';
import { drillStore, useDrill } from './src/stores/drillStore';
import { testStore, useTest } from './src/stores/testStore';

const Shell = ({ children }: { children: React.ReactNode }) => <div className="flex min-h-screen items-center justify-center bg-[#0A0A0C] p-4 text-[#FAFAFA]"><div className="w-full max-w-xl">{children}</div></div>;
const Note = ({ text }: { text: string }) => <Shell><p className="text-center text-sm text-zinc-400" role="status">{text}</p></Shell>;

function Room() {
  const record = useTest((s) => s.record);
  const busy = useTest((s) => s.busy);
  const error = useTest((s) => s.error);
  const drill = useDrill((s) => s.session);
  const sent = useRef(false);

  useEffect(() => {
    const o = host().open;
    void ('testId' in o ? testStore.getState().open(o.testId) : testStore.getState().start(o.kind, o.allowRepeats, o.allowRepeats));
  }, []);

  // A module was submitted (by you or the clock): work out what comes next.
  const mine = drill !== null && drill.exam?.testId === record?.id;
  const doneId = mine && drill.status === 'finished' ? drill.id : null;
  useEffect(() => {
    if (doneId === null) return;
    drillStore.getState().closeFinished();
    void testStore.getState().reconcile();
  }, [doneId]);

  const over = record?.status === 'finished';
  useEffect(() => {
    if (!over || sent.current) return;
    sent.current = true;
    void testStore.getState().report().then((r) => (r ? host().finished(r) : host().leave()));
  }, [over]);

  if (error && !(mine && drill.status === 'in_progress')) {
    return (
      <Shell>
        <p className="mb-4 text-sm text-red-400" role="alert">{error}</p>
        <button type="button" className="rounded-md bg-zinc-100 px-5 py-2 text-sm font-medium text-zinc-900" onClick={() => host().leave()}>Back to zeroBloat</button>
      </Shell>
    );
  }
  const test = record?.test;
  if (!record || !test) return <Note text="Building your test..." />;
  if (over) return <Note text="Scoring your test..." />;
  if (mine && drill.status === 'in_progress') return <TestRoomPlay onExit={() => host().leave()} />;
  if (doneId !== null) return <Note text="Saving your module..." />;
  if (currentStep(test)?.type === 'break') return <Break />;
  const slot = currentSlot(test);
  if (!slot) return <Note text="Updating your test..." />;
  return (
    <Shell>
      <ModuleReady
        title={moduleTitle(slot.section, slot.moduleNumber)}
        questionCount={slot.questionIds.length}
        timeLimitMs={EXAM_MODULES[slot.section].durationMs}
        routeNote={null}
        resuming={slot.sessionId !== null}
        notes={[]}
        busy={busy}
        onStart={() => void testStore.getState().startModule()}
        onLeave={() => host().leave()}
      />
    </Shell>
  );
}

/** Counts down from the saved deadline and ends by itself at zero, like the real one. */
function Break() {
  const test = useTest((s) => s.record?.test);
  const [now, setNow] = useState(Date.now);
  const ended = useRef(false);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);
  const br = test?.break ?? null;
  const left = br ? breakRemainingMs(br, now) : 0;
  useEffect(() => {
    if (!br || left > 0 || ended.current) return;
    ended.current = true;
    void testStore.getState().reconcile();
  }, [br, left]);
  if (!test || !br) return <Note text="Updating your test..." />;
  const next = test.steps.slice(test.stepIndex + 1).find((s) => s.type === 'module');
  const slot = next?.type === 'module' ? test.slots[next.key] : undefined;
  return (
    <Shell>
      <BreakScreen remainingMs={left} durationMs={br.durationMs} nextTitle={slot ? moduleTitle(slot.section, slot.moduleNumber) : 'Results'} busy={false} onEnd={() => undefined} canEndEarly={false} />
      <p className="mt-4 text-center text-xs text-zinc-400"><button type="button" className="underline" onClick={() => host().leave()}>Leave for now (the break keeps counting)</button></p>
    </Shell>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<Room />);
