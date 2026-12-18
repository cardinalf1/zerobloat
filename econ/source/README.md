# ISC XII Economics module (zeroBloat)
Rebuild: `python3 -I build_module.py` → writes ../isc-xii-economics.zbmod.json and ../../modules/ copy. Then `python3 ../../source/build.py` to rebundle zeroBloat.html.
- c1..c5.py: chapter content (helpers.py: md/callout/table/steps/interactive/mcq/num/short/long).
- ix/*.html: interactive bodies; _lib.js (SVG Plot helper) + _head.html (dark styles) are inlined into each by check.py. Preview one: `python3 check.py lvp` → lvp.preview.html.
- voice.py: Raghav's voice rule (gen-z, soft profanity max "shit") applied to tips/traps/MCQ solutions. Definitions, mug answers and model long answers stay exam-formal.
