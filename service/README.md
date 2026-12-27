# Prediction service

This is our final model as a small web service. The site asks it for a chance, for example after every pick of a draft.
Everything the model knows is in `model.json`, so this folder works on its own.

| Address | What it answers |
|---|---|
| `POST /predict` | the chance of both teams, the likely range, the reasons, the chance after every step of the draft, and the best heroes to pick next |
| `GET /track-record` | how good the site would have been on the 122 maps of the final test for which it shows a chance |
| `GET /teams` | the teams we know, with their ids |
| `GET /docs` | a page where you can try everything |

## Run it on your own computer

From the project folder:

```bash
uv run uvicorn main:app --app-dir service
```

Then open http://localhost:8000/docs. To use it in the site, start the site with `MODEL_URL=http://localhost:8000`.

## Put it online with Vercel

1. Make a **new** Vercel project from this repository. The site has its own project.
2. Set **Root Directory** to `service`. Vercel finds FastAPI by itself (it looks for `app` in `main.py`).
3. Deploy, and open the address with `/teams` behind it to check that it works.
4. In the Vercel project of the **site**, add the environment variable `MODEL_URL` with the address of this service, and
   deploy the site again.

The service has no passwords or keys.

## Before every Night Shift

Get the new maps and build the model again. Teams change quickly: a model of a month old is almost as bad as always saying
50% (see `iterations/5_draft.ipynb`). From the project folder:

```bash
uv run python src/scrape_liquipedia.py --refresh
```
```bash
uv run python src/parse_liquipedia.py
```
```bash
uv run python src/deadlock_api.py
```
```bash
uv run python src/build_dataset.py
```
```bash
uv run python src/hero_stats.py
```
```bash
uv run python src/build_model.py
```
```bash
uv run python src/export_site.py
```

The last step makes two files in `data/site/` with the real teams, players and matches. Give them to the site with these two
commands, from the `web` folder:

```bash
npx pnpm@12.14.0 import-data ../data/site/export.json --since 2026-08-01 --ranks
```
```bash
cp ../data/site/model-export.json data/model-export.json
```

Commit and push the changed files. Vercel then puts the new model and the new site online.

## Good to know

* **Team ids.** The id is the name in small letters with a `-` for everything that is not a letter or a number: `Virtus.pro`
  is `virtus-pro`. The site has to use the same ids, see `GET /teams`. A team we don't know gets 0 maps, and then the site
  shows "Not enough data to call". So that is also what you see with the made-up sample teams of the site.
* **Is the service off?** Then the site has no chances for a new draft. The track record and the old matches still work,
  because they come from `model-export.json`. Does the track record say 177 maps? Then the site still uses its made-up
  sample data.
* **Line-ups.** The site only sends teams, so the model uses the last known players of a team. After a transfer the chance is
  only right again when the new players have played a map and the model has been built again.
* **The order of a draft.** Liquipedia has the picks of a team in the right order, but not which team began. With two bans
  we let the Amber team begin, because that fits the data best. With three bans it is a guess. The chance after the whole
  draft is the same either way.
* **The season.** The numbers of the teams and the heroes only count matches from 1 August 2026 (`--since`). That is our
  own choice: we found no official start of a season.
* **The next match.** The site only shows played matches. In our download of Liquipedia, no match of the next Night Shift
  has two known teams yet.
* **The likely range.** We calculated the ratings 200 times again, every time as if other days had been played. In 8 out of 10
  of those times the chance is between the two numbers.
