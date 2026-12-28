# DLNS Predictor: the website

The Next.js app of Person B's part. It builds the chosen design
([../design/chosen/](../design/chosen/)) to the spec in
[../design/build-brief.md](../design/build-brief.md).

**Status (18 December 2026): milestone 1 of the build brief is done, and the other pages are
finished.** Every section of the Predict page works, plus the Track record and About pages, the
Teams list with a page per team, the Matches list with a page per match, a Predict page per open
match, and the Heroes table. All of it runs on a fictional sample season until the real DLNS data
(milestone 2) and the live model (milestone 3) plug into the places described below.

## Run it

Needs Node 22.12 or newer. The project uses pnpm 12.14.0, the same as JIJ Werkplezier; `npx` fetches
it if you don't have it.

```bash
npx pnpm@12.14.0 install
```

```bash
npx pnpm@12.14.0 dev
```

Open http://localhost:3000. Other scripts:

| Script | Does |
|---|---|
| `build`, `start` | Production build, then serve it |
| `typecheck` | `next typegen` and `tsc --noEmit` |
| `lint` | ESLint 9 with `eslint-config-next` |
| `test` | Vitest unit tests (`tests/unit`) |
| `test:e2e` | Playwright end-to-end and axe tests (`tests/e2e`) against the production build: run `build` with `DATASET=sample` and without `MODEL_URL` first |
| `import-data` | Turns Person A's export into `data/dlns.json` ([data/README.md](data/README.md)) |
| `make-sample` | Writes the fictional sample season in `data/sample/` (seeded, so the same every run) |

Playwright uses your installed Chrome, as in JIJ. To use another Chromium, set
`PLAYWRIGHT_CHROMIUM_PATH` to its executable.

## Where things are

| Path | What |
|---|---|
| `app/page.tsx`, `app/predict/[id]/page.tsx` | Predict page for the next match, and for any open match; both render `components/predict/PredictPage.tsx` |
| `app/teams/`, `app/matches/`, `app/heroes/` | Teams list and team page (draft fingerprint), Matches list and match page, Heroes table (`components/HeroTable.tsx`) |
| `components/predict/PredictView.tsx` | The page's state: teams, format, draft simulator, prediction requests |
| `components/predict/*` | One file per section of the design (brief, section 8) |
| `components/TrackRecordPanel.tsx` | "How sure is the model?", also on `/track-record` |
| `app/api/*` | Route handlers (brief, section 5): predict, heroes, track-record, teams, matches; their logic is in `lib/queries.ts` |
| `lib/probability.ts` | Series chance, whole percentages, confidence and frequency words (brief, section 9) |
| `lib/draft.ts` | Draft orders from `pick_ban_order`, and the simulator's moves |
| `lib/schemas.ts` | zod schemas for Person A's dataset and Person C's answers |
| `lib/model.ts`, `lib/fallback.ts` | The only door to the model, with the JSON fallback |
| `lib/deadlock-api.ts` | Heroes, ranks and ranked win rates, cached for a day, with fallbacks |
| `lib/derive.ts`, `lib/importer.ts`, `scripts/import-data.ts` | Milestone 2: stats from the match history, and the import of Person A's export |
| `data/sample/`, `scripts/make-sample.ts` | Fictional sample season and model export, written through the real import code |
| `data/*.fallback.json` | Hero and rank names with image URLs, used when the Deadlock API is down |

## How the data gets in

* **Person A's dataset.** `lib/data.ts` imports `data/dlns.json` and validates it with
  `DatasetSchema`; with `DATASET=sample` it uses `data/sample/dlns.json`. `pnpm import-data` turns
  Person A's export into `data/dlns.json` in the same shape, with the team and hero stats derived from
  the matches and, with `--ranks`, the players' ranks. The export format and the questions for Person A
  are in [data/README.md](data/README.md). Bad data fails the import and the build.
* **Person C's model.** With `MODEL_URL` set (see `.env.example`), `/api/predict` forwards the
  request to `MODEL_URL/predict` with a 3 second timeout and validates the answer. Without it, or
  when the service fails, the site uses the model export (`data/model-export.json`):
  win chances for the recorded draft, step by step. A draft that differs from the recorded one then
  gets an honest "No win chance for this draft" with undo and reset.
* **Deadlock API.** Heroes, rank badges and ranked win rates (Phantom and up, last 30 days) are
  fetched on the server and cached for a day. The browser never contacts the API: portraits come
  through `next/image` from this site. Hero art is never committed (Valve's terms).

## Deploy on Vercel

1. In Vercel, add a new project from this GitHub repository.
2. Set **Root Directory** to `web` (the app is not at the repository root). Vercel finds Next.js by
   itself.
3. Under Environment Variables, add `ENABLE_EXPERIMENTAL_COREPACK` = `1`, for Production and
   Preview. Vercel then installs the pnpm version pinned in `web/package.json` (12.14.0); without it,
   Vercel picks a pnpm version from the lockfile, which may not read this project's pnpm settings
   ([Vercel: Configuring a Build, Corepack](https://vercel.com/docs/builds/configure-a-build)).
   Add `MODEL_URL` too, once Person C's model service runs; without it the site uses the model
   export.
4. Deploy. Every push to the chosen branch deploys again; `pnpm import-data` output
   (`data/dlns.json`) is committed, so a deploy always matches the data in the repository.

## Decisions made while building (worth checking)

* **Series chance.** The map being drafted uses its own chance; maps not drafted yet use the chance
  before the draft. The design applied the drafted map's 61% to every map (66% for the series); the
  site shows 64%, because one map's draft says nothing about the next map's. `seriesWinChance` (the
  brief's formula) is still there and tested.
* **Swap keeps the model's team order.** Swapping only changes which side a team is shown on, so
  the numbers mirror exactly. Whether "team 1" itself matters to the model is open decision 7.
* **Contract changes.** `pTeam1Series` is optional (the site derives it), suggestions are a list per
  team with `when: "now" | "next"`, and the track record sends counts so the site computes the
  95% Wilson ranges itself. The brief's section 5 has the details.
* **Sample data fixes.** 18 December 2026 is a Friday (the design said Thursday). Brass Lanterns'
  average rank is computed from the roster: Phantom 5, not the design's Phantom 4.
* **A generated sample season (18 December).** The team and match pages needed more than two teams,
  so `scripts/make-sample.ts` writes a seeded, fictional season of 12 teams through the real import
  code. The semifinal, its draft, its 61% map and 64% series chances and the four earlier meetings
  stay as designed; the team numbers around them are now derived (Brass Lanterns rated 1655, not the
  design's 1612), and the track record is computed from 177 test-set maps: right on 67%, against 64%
  for "team 1 always wins".
* **Team 2 badge.** The hatch runs round a solid middle so the code stays readable.
* **Layout after the finish review.** The page container is 1280px of content plus padding, as in
  the design. On phones the navigation scrolls sideways and the controls share one row, so the win
  chance is on the first screen. The rosters and the track record run full width under the two
  columns.
* **What the card says without a win chance** depends on why: the service is down, the export lacks
  this draft, or the export has never seen these two teams. With no open match the page starts from
  the two highest-rated teams.

## Checks run on 18 December 2026

129 unit tests and 53 end-to-end tests: prediction, format, swap, draft simulator, search and role
filter, model offline, the API routes, the 390px phone, the team, match and hero pages, and axe with
zero WCAG 2.2 A and AA violations on eleven pages (every page, two team pages, two match pages and a
per-match Predict page) at desktop width, at 390px and at 320px (the WCAG reflow width). Type check,
lint and production build pass.

Reviews of the first build (16 December): an adversarial code review (29 findings, all confirmed
and fixed) and Impeccable's finish review, ending in "ship". Reviews of the new pages (18 December):
Impeccable's finish review (one material fix, then "ship"), a correctness review (10 findings), and
two review workflows that checked every fix and searched again with adversarial verification (11
more findings, all fixed with regression tests). Impeccable's detector finds nothing in the changed
files.

---

Written with the assistance of Claude Opus 5.5 (Anthropic, 2026).
