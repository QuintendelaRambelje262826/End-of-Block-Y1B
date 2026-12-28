# Prediction service

This is our final model as a small web service. The site asks it for a chance, for example after every pick of a draft.
Everything the model knows is in `model.json`, so this folder works on its own.

| Address | What it answers |
|---|---|
| `POST /predict` | the chance of both teams, the likely range, the reasons, the chance after every step of the draft, and the best heroes to pick next |
| `GET /track-record` | how good the site would have been on the maps of the final test for which it shows a chance (122 maps in December 2026) |
| `GET /teams` | the teams we know, with their ids |
| `GET /docs` | a page where you can try everything |

## Run it on your own computer

From the project folder:

```bash
uv run uvicorn main:app --app-dir service
```

Then open http://localhost:8000/docs. To use it in the site, make the file `web/.env.local` with this line, and start the site
again:

```
MODEL_URL=http://localhost:8000
```

## Show the real data on the site (only once)

The site starts with made-up sample teams.

1. Bring `web` and `service` together in one branch. Git then asks about `.gitignore`: keep the lines of both sides, because
   they keep `.env` and the private games out of Git.
2. Give the site the real teams and matches: do the two commands at the end of "Before every Night Shift". They only work after
   `npx pnpm@12.14.0 install` in the `web` folder.
3. Change eight files of the site with our patch, from the project folder. Then the site reads the real files, it starts with
   two teams of one division when there is no next match, a few labels no longer overlap, and its two READMEs are right again.
   After this we don't need the patch.

   ```bash
   git apply --ignore-whitespace service/site_changes.patch
   ```
   ```bash
   git rm -f service/site_changes.patch
   ```
4. Commit and push all changes in `web`, also the two new files `web/data/dlns.json` and `web/data/model-export.json`.

The tests of the site still use the sample teams. The browser tests need a build with those teams and without our service. In
PowerShell, from the `web` folder (the space in `" "` is needed):

```powershell
$env:DATASET="sample"; $env:MODEL_URL=" "; npx pnpm@12.14.0 build; npx pnpm@12.14.0 test:e2e; Remove-Item Env:DATASET, Env:MODEL_URL
```

After this, build the site again before you look at it with `start`.

## Put it online with Vercel

1. Merge everything into `main` first, because that is the branch that Vercel puts online.
2. Make a **new** Vercel project from this repository. The site has its own project.
3. Set **Root Directory** to `service`. Vercel finds FastAPI by itself (it looks for `app` in `main.py`).
4. Deploy, and open the address with `/teams` behind it to check that it works.
5. In the Vercel project of the **site**, add the environment variable `MODEL_URL` with the address of this service, and
   deploy the site again. Do this last: when the service is off while the site is built, the home page says "The model is not
   answering" for the first five minutes.

The service has no passwords or keys.

## Before every Night Shift

Get the new maps and build the model again, at a moment when nobody is playing a match. Teams change quickly: a model of a month
old is almost as bad as always saying 50% (see `iterations/5_draft.ipynb`).

* The first time, you need `uv sync` and your contact in `.env`: see "Rebuild the data" in `README_data.md`.
* Is there a new hero in the game? Then first delete `data/raw/heroes.json`. The second command downloads it again.

From the project folder:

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

The last step makes two files in `data/site/` with the real teams, players and matches. It also shows two lists:

* The matches that are left out, because they aren't finished. Did a team give up? Then the match is in the files when you do
  the last step again, six hours after its start.
* The players who have their Steam name, with the account id behind it. Is a name new or not nice? Then add the player to
  `data/player_names.csv` and do the last step again.

Check everything:

```bash
uv run pytest
```

When a test fails, it usually says which match is strange. Often that is a mistake on Liquipedia, like the old year in January.
Anyone can correct it there. Then start again from the first command.

Give the two files to the site, from the `web` folder:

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
  because they come from `model-export.json`.
* **Does the site say "Sample data" at the top?** Then it still uses its made-up teams, like Brass Lanterns.
* **Line-ups.** The site only sends teams, so the model uses the last known players of a team. After a transfer the chance is
  only right again when the new players have played a map and the model has been built again. The site shows the same players,
  so a stand-in or a coach who played the last map is one of them.
* **The order of a draft.** Liquipedia has the picks of a team in the right order, but not which team began. With two bans
  we let the Amber team begin, because that fits the data best. With three bans it is a guess. The chance after the whole
  draft is the same either way.
* **The season.** The numbers of the teams and the heroes only count matches from 1 August 2026 (`--since`). That is our
  own choice: we found no official start of a season.
* **The next match.** The site only knows played matches, because `parse_liquipedia.py` skips the ones without a result. So the
  home page starts with a "what if" match between the two best teams of one division.
* **The likely range.** We calculated the ratings 200 times again, every time as if other days had been played. In 8 out of 10
  of those times the chance is between the two numbers.
