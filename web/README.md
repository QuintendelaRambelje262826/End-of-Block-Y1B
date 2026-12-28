# DLNS Predictor: the website

A Next.js site that shows which team is favoured in a Deadlock Night Shift match, by how much and why. Every ban and
pick you try in the draft changes the chance right away. It also shows how often the model has been right.

It runs on the real data of the project (Night Shift matches up to 18 December 2026) and has the final model built in,
so it needs no other server and no keys.

## Run it

You need Node 22.12 or newer. `npx` downloads the right version of pnpm. From this folder:

```bash
npx pnpm@12.14.0 install
```

```bash
npx pnpm@12.14.0 dev
```

Then open http://localhost:3000. The other scripts:

| Script | Does |
|---|---|
| `build`, `start` | Makes the production build, and serves it |
| `typecheck`, `lint`, `test` | TypeScript, ESLint and the unit tests (Vitest) |
| `test:e2e` | Browser tests with accessibility checks (Playwright and axe) on the production build. Run `build` with `DATASET=sample` first |
| `import-data` | Brings new data and the new model into the site, see [data/README.md](data/README.md) |
| `make-sample` | Writes the made-up season for the tests in `data/sample/`, the same every time |

The browser tests use the Chrome on your computer. For another Chromium, set `PLAYWRIGHT_CHROMIUM_PATH`. In PowerShell
(the space in `" "` is needed, it turns off a `MODEL_URL` in `.env.local`):

```powershell
$env:DATASET="sample"; $env:MODEL_URL=" "; npx pnpm@12.14.0 build; npx pnpm@12.14.0 test:e2e; Remove-Item Env:DATASET, Env:MODEL_URL
```

After that, build the site again before you look at it with `start`.

## Pages

| Page | Shows |
|---|---|
| `/` | The chance for the next match. Without a planned match: a "what if" between the two best teams of one division. You can change the teams, the format and every step of the draft |
| `/predict/[id]` | The same for one planned match |
| `/teams`, `/teams/[id]` | The teams per division, and how one team drafts and plays |
| `/heroes` | How often every hero was picked and won in Night Shift, next to public ranked games |
| `/matches`, `/matches/[id]` | All results, and per match the drafts and what the model said before |
| `/track-record` | How often the model was right on maps it had not seen |
| `/about` | Where the data comes from, how the model works, sources |

## How it works

* **Data.** `lib/data.ts` reads the files in `data/` and checks them with the schemas in `lib/schemas.ts`. A file with
  a mistake stops the build. With `DATASET=sample` it reads the made-up season.
* **Model.** `lib/win-model.ts` is a copy in TypeScript of `../service/win_model.py`. The questions and answers in
  `../tests/fixtures/model_contract.json` check that both give the same chances. `POST /api/predict` uses it. If
  `MODEL_URL` is set (see `.env.example`), the site asks that service first, and uses its own model when there is no good
  answer within 3 seconds.
* **From chances to words.** `lib/probability.ts` works out the chance of the series, the whole percentages and the words
  ("slight edge", "2 times in 3"). `lib/prediction.ts` makes the sentences.
* **Statistics.** `lib/derive.ts` calculates the numbers of the teams and heroes when data comes in. `lib/queries.ts`
  answers the questions of the pages and the API.
* **Heroes and ranks.** `lib/deadlock-api.ts` gets the names, portraits, roles and ranked win rates from the Deadlock API
  and keeps them for a day. If the API is down, the site uses `data/*.fallback.json`. The browser only talks to our own
  site.
* **Predict page.** `components/predict/PredictView.tsx` holds the teams, the draft and the answer of the model. Every
  other file in that folder is one part of the page.

## Put it online with Vercel

1. Merge the work into `main`, the branch that Vercel puts online.
2. Make a new Vercel project from this repository and set **Root Directory** to `web`. Vercel finds Next.js by itself.
3. Add the environment variable `ENABLE_EXPERIMENTAL_COREPACK` with the value `1`. Vercel then uses the pnpm version in
   `package.json` ([Vercel: Corepack](https://vercel.com/docs/builds/configure-a-build)).
4. Deploy, and open the site on a phone and on a laptop.

`MODEL_URL` is not needed. After an `import-data`, commit the files in `data/` and push: Vercel then deploys again.

## Good to know

* **The chance of the series.** The map in the draft has its own chance. Maps that are not drafted yet use the chance
  before the draft, because one good draft says nothing about the next map.
* **Old matches.** A match page only shows the model's chance when the model had not seen that match (September to
  December 2026). For older matches it would look better than it is.
* **Season.** The statistics count from 1 August 2026. That is our own choice, because we found no official start.
* **Security.** `lib/security.ts` sets the headers. `/api/predict` refuses large or impossible requests.
* **Look.** Who designed what, and what the hackathon allows: [../design/who-made-what.md](../design/who-made-what.md).

---

Written with the assistance of Claude Opus 5.5 and Opus 5.6 (Anthropic, 2026).
