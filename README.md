# ♞ OpenRep

**Free, open-source chess opening courses** with interactive lessons, from-memory drills, spaced repetition, and a built-in Stockfish sparring partner. It's a static site that runs entirely in the browser and is hosted on GitHub Pages.

## Features

| | |
|---|---|
| 🎬 **Narrated studies** | Each chapter opens with an auto-playing walkthrough: the board follows the narration (browser text-to-speech, or captions only), with pause-and-play "your move" stops, a scrubber, speed control and a transcript. Model games included. |
| 📖 **Learn mode** | Step through each line move by move. Every one of your moves has a short explanation, with arrows and highlighted squares on the board. You play the moves yourself, guided by a blue arrow. |
| 🧠 **Drill mode** | Play your side from memory. A wrong move shakes the board and snaps back. The second miss highlights the right piece, and the third shows the answer. |
| 🔁 **Spaced repetition** | Every line you drill is scheduled with [FSRS](https://github.com/open-spaced-repetition/ts-fsrs). Its grade (Again/Hard/Good/Easy) is set automatically from your mistakes and speed. |
| 🔀 **Drill Shuffle** | Random practice across one course or every line you've learned. |
| 🏆 **Gamification** | XP, levels, daily goals, streaks, 15 achievements, an activity heatmap, and confetti. |
| 🧩 **Quizzes** | Find-the-move, punish-the-blunder and multiple-choice concept questions for every chapter, each with its own spaced-repetition card. Quiz Shuffle mixes them up. |
| 🥊 **Spar** | A bot plays the opponent side of your repertoire, weighted toward the traps your course prepares you for. Leave the book and it shows you what the course plays; when theory runs out, Stockfish takes over. |
| 🧭 **Onboarding** | Three questions (rating, 1.e4 or 1.d4, solid or sharp) build a complete repertoire, shown on the home screen with the next step for each course. |
| 🎯 **Punish It!** | A course on punishing bad opening moves, with both colours. Built from the moves club players really play: Maia (a neural network trained to play like 1100–1900 rated humans) found the common moves, Stockfish found which are mistakes. Lines show how often players make each mistake, and Spar picks them at realistic rates. Every other course also has "Off-book" lines mined the same way. |
| ✅ **Engine-checked** | Every learner move in every line, quiz and study is verified with Stockfish at depth 18 (see Writing courses). |
| 🤖 **Practice** | Play any line's final position against Stockfish 19 (WASM, runs locally) at six strength levels, with an optional evaluation bar. |
| 📊 **Explorer** | Masters and club-level statistics from the Lichess opening explorer for the current position. |
| 🎬 **Video lessons** | Privacy-friendly YouTube embeds: nothing loads until you press play. |
| 📱 **Responsive** | Phone layout with bottom tabs, focus mode in lessons, and a thumb-reach action bar. Tablet and desktop layouts use a sidebar with the board and panel side by side. Light and dark themes, four board themes. |
| 📴 **Offline** | A service worker precaches the app. Progress lives in `localStorage` and can be exported or imported as JSON. |

### Courses (v1)

| White | Black |
|---|---|
| Italian Game · London System · Queen's Gambit · Vienna Game & Gambit | Caro-Kann · Scandinavian · Sicilian Dragon · King's Indian |

Every chapter follows the same flow: **Study → Learn → Quiz → Drill**. In total: 8 courses, 103 lines (926 explained moves), 77 quizzes and 25 narrated studies, every learner move checked by Stockfish. The Italian is the most complete (22 lines, 21 quizzes, 4 studies).

## Development

```bash
npm install
npm run fetch-eco      # optional: refresh the Lichess opening-name dataset (CC0) in content/eco
npm run dev            # compiles content, then starts Vite
npm test               # unit tests (drill state machine, grading, levels)
npm run check          # svelte-check / TypeScript
npm run build          # static site in ./build
```

Requires Node 24+. Built with SvelteKit 3 (static adapter), Svelte 5 runes, Chessground, chess.js and ts-fsrs.

End-to-end and screenshot scripts use Playwright with a locally installed Edge or Chrome:

```bash
npm run build && npx vite preview --port 4173 &
node tests/e2e.mjs http://localhost:4173 italian pianissimo-main
node tests/flow.mjs http://localhost:4173 italian      # finish cards, Next line, practice, explorer, settings
node tests/shuffle.mjs http://localhost:4173 italian 9  # a whole Drill Shuffle session
node tests/crawl.mjs http://localhost:4173             # every page, full load and client-side navigation
node tests/quiz.mjs http://localhost:4173 italian two-knights-defence
node tests/study.mjs http://localhost:4173 italian giuoco-piano-the-slow-squeeze
node tests/spar.mjs http://localhost:4173 italian
node tests/onboarding.mjs http://localhost:4173
node tests/screens.mjs http://localhost:4173 ./screens
```

## Writing courses

Each course is a folder in `content/courses/<slug>/` with a `course.json` and one PGN file per chapter. Every game in a PGN file is one variation:

```pgn
[Title "Pianissimo main line"]
[Id "pianissimo-main"]
[Summary "Shown on the course page."]

{Optional intro shown before the first move.}
1. e4 {Explanation of 1.e4. [%cal Gf1c4] [%csl Rf7]} e5 2. Nf3 {...}
```

- A `{comment}` after a move explains that move. `[%cal Ge2e4]` draws arrows and `[%csl Rf7]` circles squares (colours G/R/Y/B).
- `npm run content` replays every move with chess.js. **An illegal or mistyped move fails the build.** It also warns about any of the learner's moves that have no explanation.
- If a move repeats an earlier line in the same course, it reuses that line's explanation automatically.
- `node scripts/fetch-wikibooks.mjs "Chess_Opening_Theory/1._e4/1...c6"` saves a Wikibooks page into `content/_raw/` for research and attribution.
- **Write explanations in your own words.** Do not paste video transcripts or other copyrighted text.

### Quizzes and studies

- Quizzes live in `content/courses/<slug>/quizzes/<chapter>.json` (types `find-move`, `punish`, `choice`; positions given as `moves` or `fen`; `accept`, `wrong` and `marks` optional). Every move is validated.
- Studies are PGN files in `studies/`: each game is a segment, comments are the narration, `[%pause "question"]` stops playback until the learner finds the next move, and `[Kind "model"]` marks a historical game.
- Mark opponent errors with `?`/`??` (or `[%mistake]`) and give lines a `[Kind "main|alternative|trap"]`.

### Mining human mistakes (Maia)

```bash
node scripts/setup-maia.mjs                # one-time: downloads Lc0 + Maia-1 weights into ./tools (gitignored, never shipped)
node scripts/mine-maia.mjs italian opening  # Maia 1100/1500/1900 + Stockfish -> content/mined/REPORT*.md
node scripts/maia-freq.mjs drafts.txt       # [Maia "..."] header for the move tagged ? in each draft line
```

A line's `[Maia "1100=0.24,1500=0.15,1900=0.06"]` header attaches to its first opponent mistake (or the move whose comment has `[%maia]`). Chapters can set `"side"` in course.json, so one course can teach both colours.

### Engine QA

```bash
node scripts/vet.mjs white drafts.txt     # vet draft move sequences before writing commentary
npm run sf -- "1. e4 e5 2. Nf3" --walk  # eval + best move after every ply
npm run qa                              # check every learner move (cached in content/qa-cache.json)
```

CI runs `npm run qa -- --check`, which fails if any learner move is unanalysed or loses more than 60 cp. Established book moves the engine mildly dislikes can be marked `[%theory]`. See `content/STYLE.md` for the writing guide.

## Deploying to GitHub Pages

1. Push to a GitHub repository.
2. In **Settings → Pages**, set the source to **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/deploy.yml`, which tests, builds with `BASE_PATH=/<repo-name>`, and deploys.

## Licences

- Code: **GPL-3.0-or-later** (required by Chessground and Stockfish). See `LICENSE`.
- Course text: **CC BY-SA 4.0**. See `content/LICENSE.md`.
- Opening names: lichess-org/chess-openings (CC0). Piece set: cburnett (GPL-2.0+ / CC BY-SA 3.0).

OpenRep is inspired by modern opening trainers. It is not affiliated with any of them.
