# Blackbook's AI coach, switched off

These files come from Blackbook (MIT, see `LICENSE`), commit `3ba9a8f`, unchanged. Only `coach.ts`, `coach.test.mjs`, `build.sh` and this note are new.

`build.sh` compiles them to `source/assets/bb-coach.js`, which `source/build.py` puts in the app as `BBCoach`. The app has no button, setting or key field for it, and while `AI_ENABLED` in `coach.ts` is `false` it can't make a network request. It is kept so AI can be added later.
