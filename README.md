# End of Block Y1B: Deadlock Night Shift match predictor

Our end of block challenge (Year 1, Block B), done early as an entry for the
**Deadlock Night Shift (DLNS) hackathon**. DLNS is a weekly Deadlock esports
tournament. The hackathon task we picked: **predict which team wins a match**.

* Hackathon deadline: **1 January 2027**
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

3. Open `iterations/dlns_win_predictor.ipynb` in VS Code, click **Select
   Kernel** (top right), choose **Python Environments**, then **.venv**, and
   run all cells. Prefer Jupyter in the browser? Run
   `uv run --with jupyter jupyter lab` instead.

To add a package, run `uv add <package>` and commit `pyproject.toml` and
`uv.lock`. Everyone else then runs `uv sync` again. Don't commit `.venv`; it is
in `.gitignore`.

How to rebuild the dataset, and what every column means: see
[README_data.md](README_data.md).

## Baseline to beat

The **Elo rating on its own**: right **65.1%** of the time, log loss **0.627**,
on the 166 newest Night Shift maps (September to December 2026).

Always predicting "team 1 wins" is no longer a useful baseline. In the
dataset in this repo team 1 and team 2 are shuffled, so it is right only
about 52% of the time. (The old 64% came from the SLMN data, where team 1
is usually the higher seed.)

Current best: logistic regression, **69.9%** right, log loss **0.605**
(`iterations/dlns_win_predictor.ipynb`).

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
| A. Data collection: run and extend the scrapers, clean the data, data dictionary | Person A | One clean dataset the others work from |
| B. Application: an interface that predicts based on the teams and heroes playing | Person B (Quinten) | A working website |
| C. Model iterations: shared test setup, at least one iteration per person, iteration log | Person C leads, everyone joins | Best model and the iteration log |

## Shared evaluation setup

* Train on older matches, test on newer ones (time based split): train on
  maps before 1 September 2026, test on Night Shift maps from then on.
* Compare every model to the Elo baseline (65.1% right, log loss 0.627).
  Log loss matters most, because we show win percentages.
* Log every iteration: what we tried, the result, what we learned.

## Branches

| Branch | Purpose |
|---|---|
| `main` | Integrated version of the project |
| `person-b-quinten-application` | Person B: the web application |

---

README drafted with the assistance of Claude Opus 5.5 (Anthropic, 2026).
