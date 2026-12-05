# ♞ OpenRep

**Free, open-source chess opening courses** with interactive lessons, from-memory drills, spaced repetition, and a built-in Stockfish sparring partner. It's a static site that runs entirely in the browser and is hosted on GitHub Pages.

## Features

| | |
|---|---|
| 📖 **Learn mode** | Step through each line move by move. Every one of your moves has a short explanation, with arrows and highlighted squares on the board. You play the moves yourself, guided by a blue arrow. |
| 🧠 **Drill mode** | Play your side from memory. A wrong move shakes the board and snaps back. The second miss highlights the right piece, and the third shows the answer. |
| 🔁 **Spaced repetition** | Every line you drill is scheduled with [FSRS](https://github.com/open-spaced-repetition/ts-fsrs). Its grade (Again/Hard/Good/Easy) is set automatically from your mistakes and speed. |
| 🔀 **Drill Shuffle** | Random practice across one course or every line you've learned. |
| 🏆 **Gamification** | XP, levels, daily goals, streaks, 15 achievements, an activity heatmap, and confetti. |
| 🤖 **Practice** | Play any line's final position against Stockfish 19 (WASM, runs locally) at six strength levels, with an optional evaluation bar. |
| 📊 **Explorer** | Masters and club-level statistics from the Lichess opening explorer for the current position. |
| 🎬 **Video lessons** | Privacy-friendly YouTube embeds: nothing loads until you press play. |
| 📱 **Responsive** | Phone layout with bottom tabs, focus mode in lessons, and a thumb-reach action bar. Tablet and desktop layouts use a sidebar with the board and panel side by side. Light and dark themes, four board themes. |
| 📴 **Offline** | A service worker precaches the app. Progress lives in `localStorage` and can be exported or imported as JSON. |

### Courses (v1)

| White | Black |
|---|---|
| Italian Game · London System · Queen's Gambit · Vienna Game & Gambit | Caro-Kann · Scandinavian · Sicilian Dragon · King's Indian |

8 courses, 24 chapters, 61 variations and 556 explained moves.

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

## Deploying to GitHub Pages

1. Push to a GitHub repository.
2. In **Settings → Pages**, set the source to **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/deploy.yml`, which tests, builds with `BASE_PATH=/<repo-name>`, and deploys.

## Licences

- Code: **GPL-3.0-or-later** (required by Chessground and Stockfish). See `LICENSE`.
- Course text: **CC BY-SA 4.0**. See `content/LICENSE.md`.
- Opening names: lichess-org/chess-openings (CC0). Piece set: cburnett (GPL-2.0+ / CC BY-SA 3.0).

OpenRep is inspired by modern opening trainers. It is not affiliated with any of them.
