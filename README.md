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

Always predicting "team 1 wins" is right **64%** of the time on the data we
scraped so far.

## Data sources

| Source | What we use it for | Link |
|---|---|---|
| DLNS on SLMN.GG | Match history: teams, hero picks and bans, winners. The DLNS organizers gave permission to scrape. | https://dlns.slmn.gg/ |
| Deadlock API | Hero stats, player ranks and other in game data | https://deadlock-api.com/ (API docs: https://api.deadlock-api.com/docs) |

Status: a working scraper (not in this repo yet) has collected 485 maps from
317 matches, August 2025 to December 2026.

## Task split

| Part | Owner | Deliverable |
|---|---|---|
| A. Data collection: run and extend the scrapers, clean the data, data dictionary | Person A | One clean dataset the others work from |
| B. Application: an interface that predicts based on the teams and heroes playing | Person B (Quinten) | A working website |
| C. Model iterations: shared test setup, at least one iteration per person, iteration log | Person C leads, everyone joins | Best model and the iteration log |

## Shared evaluation setup

* Train on older matches, test on newer ones (time based split).
* Compare every model to the 64% "team 1 wins" baseline.
* Log every iteration: what we tried, the result, what we learned.

## Branches

| Branch | Purpose |
|---|---|
| `main` | Integrated version of the project |
| `person-b-quinten-application` | Person B: the web application |

---

README drafted with the assistance of Claude Opus 5.5 (Anthropic, 2026).
