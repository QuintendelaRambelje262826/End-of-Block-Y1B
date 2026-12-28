# The data of the site

Scripts make these files. Don't change them by hand.

| File | What | Made by |
|---|---|---|
| `dlns.json` | Teams, players, matches with drafts, and the statistics per team and hero | `import-data`, from `../../data/site/export.json` |
| `model-export.json` | The track record, and what the model said about the maps it had not seen | `import-data`, from `../../data/site/model-export.json` |
| `model.json` | The model: the strength of every team and the points of every hero | `import-data`, from `../../service/model.json` |
| `heroes.fallback.json`, `ranks.fallback.json` | Names and picture addresses for when the Deadlock API is down | From the Deadlock API |
| `sample/` | A made-up season with 12 teams, for the browser tests | `make-sample` |

**Licence.** `dlns.json` and `model-export.json` are based on [Liquipedia](https://liquipedia.net/deadlock) and are shared
under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). We corrected mistakes and added our own statistics.
The ranks of the players come from the [Deadlock API](https://deadlock-api.com/).

## New data

First do the steps in [../../service/README.md](../../service/README.md), "Before every Night Shift". Then, from the `web`
folder:

```bash
npx pnpm@12.14.0 import-data
```

It checks all three files first. When something is wrong, it says which field and writes nothing. Two options:

* `--since 2026-08-01`: from when the statistics count. This date is the default.
* `--no-ranks`: don't ask the Deadlock API for the ranks of the players.

## What the export has to look like

`src/export_site.py` makes `export.json` with three lists: `teams`, `players` and `matches`.

| List | Field | Meaning |
|---|---|---|
| teams | `id`, `name` | The id is the same as in the model: `virtus-pro` for Virtus.pro |
| | `code` | 2 to 5 capital letters or digits, different for every team |
| | `division` | `EU`, `NA` or `APAC` |
| players | `name`, `teamId` | The team the player is in now |
| | `steamId` | Optional, 17 digits. Only used to look up the rank, and never written to `dlns.json` |
| matches | `id`, `start` | `start` is a date and time with a time zone |
| | `division`, `shift`, `round` | Texts, for example `EU`, `Shift #69` and `final` |
| | `bestOf` | 1, 3 or 5 |
| | `team1Id`, `team2Id` | Two different teams from the list |
| | `score` | Optional: `[maps of team 1, maps of team 2]`. Leave it out for a match that still has to start |
| | `maps` | Every map: `mapNumber`, `format` (`2-ban` or `3-ban`), `steps` and `winner` (1 or 2) |
| steps | `step`, `team`, `action`, `heroId` | The draft in order: 16 steps with two bans per team, 18 with three. An empty list when we don't know the draft |

The import also checks that ids and codes are unique, that every match has teams that exist, that a hero is in a draft only
once, that no score is higher than possible, that no team won more maps than its score says, and that the model knows
every team. The track record has to be of the same model, with a chance for every one of its test maps. The exact rules are
in `../lib/schemas.ts` and `../lib/importer.ts`.

## What the site works out itself

* Per team: matches and maps won, the last five matches, the DLNS rating (Elo over maps, 1500 is average) with its place in
  the division, the most picked heroes, and the bans by and against the team.
* Per hero: maps picked, won and banned.
* `dataUpTo`: the start of the newest finished match, shown at the top of every page.

---

Written with the assistance of Claude Opus 5.5 and Opus 5.6 (Anthropic, 2026).
