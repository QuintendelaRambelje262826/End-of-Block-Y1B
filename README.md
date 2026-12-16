# End of Block Y1B: Deadlock Night Shift match predictor

Our end of block challenge (Year 1, Block B), done early as an entry for the
**Deadlock Night Shift (DLNS) hackathon**. DLNS is a weekly Deadlock esports
tournament. The hackathon task we picked: **predict which team wins a match**.

* Hackathon deadline: **1 January 2027**
* Success: a submitted hackathon entry that beats the baseline, or gives better
  win probabilities than it.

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

## Where things are

| Path | What |
|---|---|
| [PRODUCT.md](PRODUCT.md) | Product brief: users, purpose, constraints |
| [DESIGN.md](DESIGN.md) | The design system as built: colours, type, shapes, components, rules (written from the site by Impeccable's documenter) |
| [design/](design/README.md) | Person B's design: the chosen design, the four options, the research with sources |
| [design/build-brief.md](design/build-brief.md) | The spec for building the website in Next.js, including the data contract with Person A and Person C |
| [web/](web/README.md) | The website (Next.js), runs on sample data until Person A's dataset and Person C's model plug in. How to run it is in its README |
| [.claude/skills/](.claude/skills/SOURCES.md) | The design skills for Claude Code (the same as in JIJ Werkplezier) |

---

README drafted with the assistance of Claude Opus 5.5 (Anthropic, 2026).
