# Code from Blackbook

The files under `src/` come from Blackbook (MIT, see `LICENSE`), commit `3ba9a8f`. `build.mjs` compiles them into `source/assets/`, and `source/build.py` puts the results in the app. After changing anything here:

    npm install && npm run build

| Output | What it is |
|---|---|
| `bb-room.js`, `bb-room.css` | The test room. `source/src/bbtest.js` opens it in a full-screen frame, so the app's theme, shortcuts and search can't reach it. |
| `bb-engine.js` | The test builder's checks (`BBEngine`), used on the setup page. |
| `bb-coach.js` | The AI coach (`BBCoach`), switched off. The app has no button, setting or key field for it, and while `AI_ENABLED` in `coach.ts` is `false` it can't make a network request. It is kept so AI can be added later. |

## What is new here

- `room.tsx`, `engine.ts`, `coach.ts`: the three entry points.
- `adapt/`: stand-ins for Blackbook's storage, telemetry and Desmos loader. `adapt/host.ts` lists everything the room asks the app for.
- `room.css`, and the light palette in `build.mjs`.

## What was changed in `src/`

- One-module tests, kinds `rw1` and `math1`: `types/test.ts`, `services/test/flow.ts`, `services/test/preflight.ts`, `stores/testStore.ts`.
- Wording that named Blackbook's own settings or features: `CalculatorPanel.tsx`, `TestRoom.tsx`.
- The zoom figure hides at 100%: `TestRoomHeader.tsx`. Class names for the phone layout: `SplitPanes.tsx`.
