# End of Block Y1B: Deadlock Night Shift match predictor

Our end of block challenge (Year 1, Block B), done early as an entry for the
**Deadlock Night Shift (DLNS) hackathon**. DLNS is a weekly Deadlock esports
tournament. The hackathon task we picked: **predict which team wins a match**.

* Hackathon deadline: **before 1 January 2027**, so hand it in on 31 December at
  the latest, through the form on [hackathon.dlns.gg](https://hackathon.dlns.gg/)
* Success: a submitted hackathon entry that beats the baseline, or gives better
  win probabilities than it.

## Setup

We use [uv](https://docs.astral.sh/uv/) for Python and packages. The exact
versions everyone uses are in `uv.lock`, so the notebooks give the same
results on every laptop.

1. Install uv (once per computer).

   Windows (PowerShell):

   ```powershell
   powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
   ```

   macOS / Linux:

   ```bash
   curl -LsSf https://astral.sh/uv/install.sh | sh
   ```

2. In the repository folder, create the environment. This makes a `.venv`
   folder with Python 3.13 and all packages (uv downloads Python itself if you
   don't have it):

   ```
   uv sync
   ```

3. Open a notebook from `iterations/`, for example `5_draft.ipynb`, in
   VS Code, click **Select Kernel** (top right), choose **Python
   Environments**, then **.venv**, and run all cells. Prefer Jupyter in the
   browser? Run `uv run --with jupyter jupyter lab` instead.

To add a package, run `uv add <package>` and commit `pyproject.toml` and
`uv.lock`. Everyone else then runs `uv sync` again. Don't commit `.venv`; it is
in `.gitignore`.

Changed something in `src/` or `service/`? Run the tests, it takes about two
minutes: `uv run pytest`. One of the five models of iteration 7 needs an extra
package. To test that one too: `uv run --group experiments pytest`.

How to rebuild the dataset, and what every column means: see
[README_data.md](README_data.md).

## Baseline to beat

The **Elo rating on its own**: right **65.1%** of the time, log loss **0.627**,
on the 166 newest Night Shift maps (September to December 2026).

Always predicting "team 1 wins" is no longer a useful baseline. In the
dataset in this repo team 1 and team 2 are shuffled, so it is right only
about 52% of the time. (The old 64% came from the SLMN data, where team 1
is usually the higher seed.)

Current best: our final model, **71.7%** right, log loss **0.567**
(`iterations/5_draft.ipynb`).

## The final model

Every player has a rating. It goes up after a win and down after a loss, like
an Elo rating in chess. After every map it also moves a bit towards the level
of the team. A team is as strong as the average of its three best players, and
every picked hero adds or takes away a few points. The difference between the
two teams gives the chance to win.

Our site only knows the names of the teams, not who is going to play. There
the model gets 69.7% of the maps right (of the 122 maps for which the site
shows a chance).

* Everything we tried and what we learned: [iterations/README.md](iterations/README.md)
* The website, with this model built in: [web/README.md](web/README.md)
* The model as a separate service, and how to update everything:
  [service/README.md](service/README.md)

## Data sources

| Source | What we use it for | Link |
|---|---|---|
| Liquipedia | Match history of all pro Deadlock tournaments (including every Night Shift): teams, sides, hero picks and bans, winners. Licensed CC BY-SA 3.0, so we credit Liquipedia. | https://liquipedia.net/deadlock |
| Deadlock API | Per-player stats of each map (K/D/A, souls, damage) and the hero list | https://deadlock-api.com/ (API docs: https://api.deadlock-api.com/docs) |
| DLNS on SLMN.GG | Match history: teams, hero picks and bans, winners. The DLNS organizers gave permission to scrape. | https://dlns.slmn.gg/ |

Status: the dataset in this repo (`data/`) comes from Liquipedia and the
Deadlock API: 4610 maps, 636 of them Night Shift, June 2024 to December 2026.
How to rebuild it and what every column means: [README_data.md](README_data.md).
The SLMN.GG scraper (485 maps from 317 matches) is not in this repo yet.

## Task split

| Part | Owner | Deliverable |
|---|---|---|
| A. Data collection: run and extend the scrapers, clean the data, data dictionary | Person A (Colin) | One clean dataset the others work from |
| B. Application: an interface that predicts based on the teams and heroes playing | Person B (Quinten) | A working website |
| C. Model iterations: shared test setup, at least one iteration per person, iteration log | Person C (Angel) leads, everyone joins | Best model and the [iteration log](iterations/README.md) |

## Shared evaluation setup

* Train on older matches, test on newer ones (time based split).
* Choose with the **backtest**: 340 Night Shift maps from October 2025 to
  August 2026, month by month. Report with the **final test**: the 166 Night
  Shift maps from 1 September 2026 on. Both are in `src/evaluation.py`.
* A machine learning model is trained on the maps before the test month, and
  for the final test on the maps before 1 September. Elo ratings keep learning
  during the test, but only from maps that ended before the next one started.
  (The team Elo uses the dates on Liquipedia. A few are wrong, so for 5 of the
  506 test maps it already knew a later result.)
* Compare every model to the Elo baseline (final test: 65.1% right, log loss
  0.627). Log loss matters most, because we show win percentages.
* Log every iteration: what we tried, the result, what we learned.

## Branches

| Branch | Purpose |
|---|---|
| `main` | Integrated version of the project |
| `person-b-quinten-application` | Person B: the web application |

## Where things are

| Path | What |
|---|---|
| [src/](README_data.md), `data/` | Person A's part: the scripts that make the dataset, and the dataset |
| [iterations/](iterations/README.md) | Person C's part: every model we tried, in notebooks |
| [service/](service/README.md) | The final model as a small web service, and the steps before every Night Shift |
| [web/](web/README.md) | Person B's part: the website, with the real data and the final model built in |
| [design/](design/README.md) | How the design of the website came about, and [who made what](design/who-made-what.md) |
| [CLAUDE.md](CLAUDE.md) | What Claude Code has to know in this project, with the hackathon's rule about AI |
| `tests/`, `web/tests/` | The tests: `uv run pytest` for Python, and see [web/](web/README.md) for the site |

## How we used AI

The hackathon allows AI for code only ([rules](https://hackathon.dlns.gg/#rules)). For the website, Claude Code wrote the
code, the tests, the texts and the documentation. There are no pictures made by AI in it. The first layout of the site was
proposed by Claude and chosen by Quinten: [design/who-made-what.md](design/who-made-what.md) tells exactly what was made
by whom.

---

README written with the assistance of Claude Opus 5.5 and Opus 5.6 (Anthropic, 2026).
