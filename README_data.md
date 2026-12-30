# DLNS win predictor: dataset

A dataset of professional Deadlock matches for predicting who wins a **Deadlock Night Shift**
map from the two teams and their drafted heroes. Made for the
[Night Shift Hackathon](https://hackathon.dlns.gg).

`iterations/dlns_win_predictor.ipynb` is a starter notebook: time-based split, Elo baseline, logistic
regression and gradient boosting with `TimeSeriesSplit` CV, a calibration check, and a
`show_prediction(...)` helper that prints "Team A x% - y% Team B" for a map and a Bo3.

## Sources

| source | what we take | how |
|---|---|---|
| [Liquipedia Deadlock](https://liquipedia.net/deadlock) | every tournament page with match results: teams, rosters, sides, 6 picks + bans per team, winner, length, in-game match id | MediaWiki API, 1 request / 2 s, gzip, User-Agent with contact info ([API terms](https://liquipedia.net/api-terms-of-use)) |
| [deadlock-api.com](https://deadlock-api.com) | per-player stats for each match id: Steam account, hero, K/D/A, net worth, damage, healing | `/v1/matches/{id}/metadata`, 2 requests / s, cached copies only (`disable_steam=true`) |

**Not used:** [EDL](https://edl.gg) has no public API and its `robots.txt` opts out of AI agents and AI training, so it's not scraped.

**Licence / attribution:** Liquipedia text and data are licensed
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). If you publish this dataset or show
it on stream, credit Liquipedia and share derived data under the same licence. Liquipedia says its
MediaWiki API is meant for editing; for a long-running service (e.g. a live overlay that refreshes
during broadcasts) apply for their [LiquipediaDB API](https://liquipedia.net/api) instead of re-scraping.

## Rebuild the data

From the repository root (`uv sync` first, see `README.md`):

```
copy .env.example .env                  # then put your contact (email or URL) in .env
uv run python src/scrape_liquipedia.py  # ~1-2 min  -> data/raw/liquipedia_pages.jsonl, liquipedia_team_redirects.json
uv run python src/parse_liquipedia.py   # seconds   -> data/processed/{tournaments,series,maps,rosters}.csv
uv run python src/deadlock_api.py       # ~1 h first time, resumable -> data/raw/deadlock_api/*.csv
uv run python src/build_dataset.py      # seconds   -> data/processed/model_dataset.csv + summaries
uv run python src/hero_stats.py         # ~1 min    -> data/raw/deadlock_api/hero_days.csv
uv run python src/build_model.py        # seconds   -> data/processed/strengths.csv, service/model.json
uv run python src/export_site.py        # seconds   -> data/site/export.json, data/site/model-export.json
```

`scrape_liquipedia.py` reuses its cache unless you pass `--refresh` (do that before every Night Shift, then run all steps again).
`deadlock_api.py` only fetches match ids it hasn't seen; `--scope dlns-teams` limits it to maps of Night Shift teams.

## Files

```
src/
  http_client.py        polite HTTP client (rate limit, retries, keep-alive, gzip)
  scrape_liquipedia.py  step 1: download tournament wikitext + resolve team name redirects
  wikitext.py           small MediaWiki template parser
  parse_liquipedia.py   step 2: wikitext -> tidy tables
  deadlock_api.py       step 3: player stats per match id + hero list + Steam names
  features.py           MatchHistory: leak-free pre-match features (Elo, form, draft, players)
  build_dataset.py      step 4: model_dataset.csv and Night Shift team/player summaries
  predictor.py          map and best-of-N win probability for a new matchup (iteration 1)
  evaluation.py         the test setup that every iteration uses: backtest, final test and scores
  hero_stats.py         step 5: how strong every hero is, from public games
  player_ratings.py     a rating for every player, and the strength of a team
  build_model.py        step 6: the final model, for the notebooks and for the site
  export_site.py        step 7: the teams, players, matches and our old chances, for the pages of the site
  private_games.py      only for iterations 3 and 4: download the private games of pro players (not in git)
service/                the prediction service for the site
iterations/             the notebooks and the iteration log
tests/                  run them with: uv run pytest
data/raw/               downloads (re-creatable)
data/processed/         the tables below
data/site/              the two files for the site (how to use them: service/README.md)
data/player_names.csv   the names of the players on the site, see below
```

### `data/processed/model_dataset.csv`: one row per pro map (the one to train on)

| column(s) | meaning |
|---|---|
| `map_uid`, `series_uid`, `match_id` | ids (`match_id` = Deadlock's in-game id, empty if unknown) |
| `datetime_utc`, `tournament`, `tier`, `bestof`, `map_number` | context. `tier` 1 = biggest events ... 5 = small cups |
| `is_dlns` | the map was played at a Night Shift event |
| `team1`, `team2`, `swapped` | team order is **randomly shuffled** (seed 42); `swapped` says whether it was flipped from Liquipedia's order |
| `has_draft`, `draft_source` | heroes known, from Liquipedia or (if missing there) from the Deadlock API |
| `has_player_stats` | the match id was found and verified in the Deadlock API |
| `t1_heroes`, `t2_heroes` | the 6 heroes per team, `;`-separated |
| `t1_is_amber` | 1 = team 1 played Amber, 0 = Sapphire, empty = unknown |
| `t1_*`, `t2_*`, `diff_*` | features per team and their difference (team 1 minus team 2), see below |
| `elo_win_prob` | Elo's own probability that team 1 wins |
| `h2h_maps`, `h2h_t1_wr` | earlier maps between these two teams and team 1's (smoothed) win rate in them |
| `hero_<name>` | +1 team 1 picked the hero, -1 team 2 picked it, 0 neither |
| `team1_win` | **target**: 1 if team 1 won the map |

Per-team features (all computed from **earlier** maps only):

| feature | meaning |
|---|---|
| `elo` | Elo rating over all pro maps (start 1500, K = 32) |
| `maps_played` | number of earlier pro maps |
| `form` | win rate over the last 10 maps, smoothed towards 50% |
| `hero_meta_wr` | average pro win rate of the 6 picked heroes over the last 120 days |
| `team_hero_games` | how many earlier maps the team played its picked heroes (comfort picks) |
| `team_hero_wr` | the team's own win rate on its picked heroes |
| `player_kda`, `player_nw_per_min`, `player_dmg_per_min`, `player_wr` | average of the players' last 15 maps (Deadlock API); if the lineup of this map is unknown, the team's last known lineup |
| `players_known` | how many of those players have stats |

### Other tables

| file | one row per | notes |
|---|---|---|
| `maps.csv` | played map | raw parsed version, Liquipedia team order (team 1 wins ~61% here: higher seeds are listed first) |
| `series.csv` | match (Bo1/Bo3/...) | scores, stage, round, walkovers |
| `tournaments.csv` | tournament | tier, dates, patch, prize pool, `is_dlns` |
| `rosters.csv` | (tournament, team, person) | listed players/subs/coaches as written on Liquipedia |
| `map_players.csv` | player per map | Steam `account_id`, current `steam_name`, hero, K/D/A, net worth, damage, ... linked to the Liquipedia team |
| `dlns_teams.csv` | Night Shift team | current Elo, Night Shift record, last known lineup |
| `dlns_players.csv` | Steam account seen at Night Shift | maps, win rate, teams, most played heroes |
| `strengths.csv` | pro map | our own numbers: `strength1/2` (strength of both teams at the start of the map, with the players who really played if the Deadlock API knows them, and otherwise the last known players), `site1/2` (what our site knew one day before, with the last known players), `draft1/2` (points of the picked heroes) |
| `five_models.csv` | map in the tests of iteration 7 | which test it is in, who won, and the chance of every model, with the players who really played (`src/compare_models.py`) |
| `tuning_maps.csv` | map in the tests of iteration 8 | the same, but with what our site knows: the last known players and a file of the day before. `shown`: our site would have shown a chance (`src/tune_models.py`) |
| `tuning_settings.csv` | group of settings that iteration 8 tried | its log loss on the backtest |

### `data/player_names.csv`: the names of the players on the site

Many Steam names are jokes, so the site shows the name on Liquipedia. We made this list one time, in December 2026, for the
players in the last line-up of every team: the Steam `account_id` and the `name`. No source has both, so we looked for the
same name, or else for the person who was in the roster of the same teams at the same events. To test this, we hid the names
of 133 players that we already knew: it found 129 of them again. A player with an empty name is not on the site, and a player
who is not in the list has their Steam name.

## Known limitations

- Older matches (2024 to mid 2025) usually have no Deadlock API data, so player features are mostly empty there.
- Some maps on Liquipedia have no draft or no side; `has_draft` lets you filter them.
- A Liquipedia match id is only trusted when the API's winner and at least 4 of each team's 6 heroes agree.
- Match times are converted to UTC with a fixed offset per time zone abbreviation, which can be off by an hour around DST changes.
- Team rebrands are merged only when Liquipedia redirects the old name to the new team page.
- Steam names change; use `account_id` as the player key.
- A few maps on Liquipedia have a mistake. Two maps have the wrong winner: Deadlock Night Shift 27 EU (Leviathan against Lowkey W) and EGB Deadlock Cup 5 (co4golda against Ai Agents). Maybe Deadlock Collegiate Series Pre-Season 4 too (Texas Tech against Penn State, map 2), but there the length is also different. In 28 maps the heroes are listed under the wrong team, and in 31 maps a team has a wrong hero. For the pages of the site, `export_site.py` puts the Night Shift ones right. The model still learns from the maps as they are on Liquipedia.
- Two teams are in the data under two names, because the redirects only work with the same capital letters: "bunny with clock" is Bird With Clock and "pulsar esports" is Aimerz Esports.
- For 1 in 100 maps the time on Liquipedia is more than two days wrong. Most times of APAC Night Shifts are 14 hours off: CST is China Standard Time there, and we read it as the American one. When the match id is known, `player_ratings.py` uses the real time from the Deadlock API. Six Night Shift matches only have a date, so the site shows them at midnight (UTC).
- Three events are not 6 against 6: BINAMO 2x2 and two Death Slam Street Brawls (42 maps).
