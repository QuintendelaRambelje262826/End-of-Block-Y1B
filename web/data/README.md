# web/data: what the site reads

| File | What | Made by |
|---|---|---|
| `sample/dlns.json` | Sample season with 12 fictional teams and 115 matches, every map drafted; keeps the semifinal and the numbers of the chosen design | `pnpm make-sample` (seeded, the same every run) |
| `sample/model-export.json` | Sample model export: the semifinal's draft step by step, a chance for 177 finished test-set maps, and the track record computed from them | `pnpm make-sample` |
| `heroes.fallback.json`, `ranks.fallback.json` | Hero and rank names with image URLs (no images), for when the Deadlock API is down | From the Deadlock API |
| `dlns.json` | The real dataset | `pnpm import-data` from Person A's export |
| `model-export.json` | The real model export: the track record and a chance for each of its maps | `src/export_site.py`, then copied to this folder |

## For Person A: the export format

`scripts/import-data.ts` reads one JSON file with three lists. It is the data contract of the build brief
(section 5), so the site and the model read the same thing. The importer refuses a file that breaks a
rule below and says which field is wrong; nothing is written then.

```json
{ "teams": [ ... ], "players": [ ... ], "matches": [ ... ] }
```

### teams

| Field | Type | Required | Meaning, and the SLMN.GG field it likely comes from |
|---|---|---|---|
| `id` | text | yes | The SLMN.GG team record id. Unique |
| `name` | text | yes | "Brass Lanterns" |
| `code` | text | yes | Short code shown in badges, 2 to 5 capital letters or digits, unique: "BRL" |
| `division` | `"EU"`, `"NA"` or `"APAC"` | yes | The team's DLNS division |
| `logoUrl`, `color` | text | no | Only shown as the team's own badge |

### players

| Field | Type | Required | Meaning |
|---|---|---|---|
| `name` | text | yes | Player name as shown on SLMN.GG |
| `teamId` | text | yes | The team they play for now (a `teams[].id`) |
| `steamId` | text, 17 digits | no | Steam64 id (SLMN.GG `steam_id`). Needed for ranks: `--ranks` asks the Deadlock API |
| `rank` | `{ "tier": 0-11, "subrank": 1-6 }` | no | Leave it out; `--ranks` fills it in |

### matches

| Field | Type | Required | Meaning, and the SLMN.GG field |
|---|---|---|---|
| `id` | text | yes | The SLMN.GG match record id |
| `start` | ISO date-time with zone | yes | `start`, for example `"2026-12-18T20:00:00Z"` |
| `division` | text | yes | `division` |
| `shift` | text | yes | `sub_event`: "Shift #67" |
| `round` | text | yes | `round`, written to follow "Shift #67, ...": "playoffs semifinal" |
| `bestOf` | 1, 3 or 5 | yes | `2 x first_to - 1` |
| `team1Id`, `team2Id` | text | yes | The two `teams[].id`, in the order of SLMN.GG's `teams` (check `flip_teams`, below) |
| `score` | `[team 1 maps, team 2 maps]` | no | `score_1`, `score_2`. Leave out for a match that has not started |
| `maps` | list, below | yes | Empty list if there are no map details |
| `slmnUrl` | URL | no | The match page on SLMN.GG |

### maps (inside a match)

| Field | Type | Required | Meaning |
|---|---|---|---|
| `mapNumber` | 1 to 5, at most `bestOf`, once per match | yes | Order in the series |
| `format` | `"2-ban"` or `"3-ban"` | yes | 16 or 18 steps in `pick_ban_order` |
| `steps` | list, below | yes | The whole draft in order; empty if unknown |
| `winner` | 1 or 2 | no | `winner`, as team 1 or team 2 of the match. Leave out while the map is not finished |

### steps (inside a map)

Build them from `pick_ban_order` (for example `"ban1,ban2,pick1,..."`) together with `team_1_picks`,
`team_2_picks`, `team_1_bans` and `team_2_bans`, taking each team's heroes in order.

| Field | Type | Required | Meaning |
|---|---|---|---|
| `step` | 1 to 18 | yes | Position in the draft |
| `team` | 1 or 2 | yes | Which team of the match acts |
| `action` | `"ban"` or `"pick"` | yes | |
| `heroId` | number | no | The Deadlock API hero id (SLMN.GG hero `internal_game_id`). Leave out for steps not done yet |

### Rules the importer checks

* Team ids and codes are unique; every `teamId`, `team1Id` and `team2Id` names a team in the file.
* A match has two different teams, and no score above the maps needed to win.
* A draft has exactly 16 steps (2 bans each) or 18 (3 bans each), numbered 1 upwards, 6 picks per team.
* Done steps come first (a draft never skips a step), and a hero appears at most once per map.
* Each map number appears once per match, and none is above the match's `bestOf`.

### What the site works out itself

* `teamStats`: match and map records, the last five matches, the DLNS rating (Elo over maps, 1500 is
  average) and its rank, and each team's three most picked heroes (`lib/derive.ts`).
* `heroStats`: maps picked and won per hero, DLNS only.
* `dataUpTo`: the Shift of the latest finished match, shown in the top bar.
* `seasonStart`: the `--since` date, when given; the team pages' season line starts there, like the stats.
* `draftedMaps` and each team's `draft`: picks, bans and bans against, counted over decided maps with a
  recorded draft; the denominators for every pick and ban rate.

## Running the import

```bash
npx pnpm@12.14.0 import-data path/to/export.json --since 2026-08-01 --ranks
```

`--since` limits the derived stats to the season (comfort heroes say "this season"); `--ranks` needs
network access to api.deadlock-api.com. Then build the site again.

## Questions for Person A

1. What does `flip_teams` do: does it swap the teams' order, and do `team_1_picks` and `winner` follow it?
2. Does SLMN.GG have a short team code? If not, we make one from the name and check it with you.
3. When did the current DLNS season start (for `--since`)?
4. What makes a team "team 1" in the records (seeding, side, signup order)? This decides how to explain
   the 64% baseline (build brief, open decision 7).

---

Written with the assistance of Claude Opus 5.5 (Anthropic, 2026).
