# Course writing style guide

OpenRep courses should feel like a friendly coach sitting next to you, not a database. Everything here is written in our own words (CC BY-SA 4.0).

## Voice
- **Second person, present tense.** "We take the centre", "Your knight heads for g3".
- **Every learner move answers "why?"** One or two sentences in Learn. Studies can be longer.
- **Name the plans.** "The knight tour", "the Fried Liver", "the pyramid". Names are hooks for memory.
- **Flag danger.** Start trap warnings with "Watch out" or "A sneaky trap".
- **Be honest.** If a historical move is dubious, say so. If Black has compensation, say so.
- **Light humour is welcome.** Sarcasm and put-downs of opponents are not.

## Structure of a course
1. **Main line chapters**: the critical lines, `[Kind "main"]`.
2. **Alternatives**: other reasonable replies, `[Kind "alternative"]`.
3. **Traps and opponent mistakes**: what club players actually play and how to punish it, `[Kind "trap"]`. Mark the opponent's error with `?` or `??` (or `[%mistake]`).
4. **A study per chapter**: 2–3 narrated segments with at least one `[%pause "question"]`. Model games use `[Kind "model"]` and a `[White]`/`[Black]`/`[Event]`/`[Date]` header.
5. **Quizzes per chapter** (`quizzes/<chapter>.json`): a mix of `find-move`, `punish` and `choice`. Accept every engine-equivalent alternative in `accept`, and give specific feedback for tempting wrong moves in `wrong`.

## Quality bar
- `npm run content` must pass with **no warnings** (every learner move has an explanation).
- `npm run qa` must report **0 flagged**. If an established book move is mildly disliked by the engine, mark it `[%theory]` (allowed up to 150 cp) and say why it's still played.
- Draft move sequences first and vet them with `node scripts/vet.mjs white drafts.txt` before writing commentary.
- Use `node scripts/sf.mjs "1. e4 e5 ..." --multipv 3` to check alternatives and continuations.
- Don't paste text from books, videos or websites. Use them to check facts, then write it yourself.
