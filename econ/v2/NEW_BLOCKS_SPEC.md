# New block types for app v1.0.2 (needed by Econ module v2, study-lesson-architect skill)

1. **screen** `{type:"screen", title}` - starts a new screen. A lesson = run of screens. Show one screen at a time with Back/Next + dot progress (or at least a clear numbered break "01 · title"). Title is a question or takeaway.
2. **predict** `{stem, options[], answer, feedback[] (one line per option), reveal (md)}` - prediction gate. Hide the rest of the current screen (until next `screen`) until they tap an option; then show feedback[i] + reveal and unhide. Record latency.
3. **mcq/check** - optional `feedback[]` per option, shown inline for the picked option. `solution` stays = why the right one holds.
4. **cloze** `{term, text}` - keywords marked `[[word]]`. Stage 1: [[ ]] words blank (tap-reveal or type). Stage 2: every other clause (split on , ; :) blank. Stage 3: only term shown, recall, reveal, self-rate Missed/Shaky/Knew. Store latency + rating like mug cards.
5. **faded** `{title, steps:[{md, blank?:true, options?:[...], answer?:index}]}` - worked example; blank steps show options as buttons, md hidden until they pick right. In order.
6. **sort** `{title, buckets:[...], items:[{text, bucket:index, why}]}` - tap item then bucket; 30 s timer; show why on miss; record hesitation.
7. **chain** `{stem, slots:[{label, options, answer}, ...], feedback}` - 2-slot give-reasons builder (Principle / Applies because).
8. **anatomy** `{title, parts:[{label, md}]}` - parts in rubric order. Labels shuffled; tap them in the right order; then the full model answer shows with each part tagged.
9. **basis** `{title, head:[Basis, A, B], rows:[[basis, a, b]]}` - distinguish drill: recall basis column first (tap to reveal each), then reveal a/b per row.
10. **callout tones** - only `def` and `trap` are boxed. New `rule` = 3px left accent strip, no box/fill (formulas, rules). Render tip/exam/note as the strip too.
11. **questions** - `concept_tags:[...]` (interleaving + weakest-topic stats) and `expected_latency_ms` (hesitant = slower than this; correct-but-slow >6 s returns sooner in review).
12. **interactive** - iframe may `postMessage({zb:"check", ok:true|false})`; optional, ignore if unwanted.

Iframe palette used: MODULE_FORMAT.md (#15171e, #ecebe4, #f2d24b, blue #7aa7ff / coral #ff8f6b / violet #b49cff / mint #63d9a8).
