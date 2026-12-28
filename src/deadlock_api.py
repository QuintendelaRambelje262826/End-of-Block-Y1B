"""Step 3: per-player stats for each map from https://api.deadlock-api.com.

Liquipedia gives us the in-game `match_id` of most maps. For each one we fetch the
match metadata and keep one row per player: Steam account id, side, hero, K/D/A,
net worth, damage, healing, etc. That lets us follow *players* across teams
(stand-ins, roster changes) and build player-form features.

Input:  data/processed/maps.csv   (from parse_liquipedia.py)
Output: data/raw/deadlock_api/match_players.csv  (one row per player per map)
        data/raw/deadlock_api/match_status.csv   (which match ids worked)
        data/raw/deadlock_api/steam_names.csv    (current Steam names of those accounts)
        data/raw/heroes.json                     (hero id -> name)

The script is resumable: match ids already in match_status.csv are skipped.
By default it only fetches maps that involve a team that has played Night Shift
(`--scope dlns-teams`); use `--scope all` for every pro map.

Run from the project folder:  python src/deadlock_api.py
"""

from __future__ import annotations

import argparse
import csv
import json

import pandas as pd

from http_client import PROJECT_DIR, HttpError, PoliteClient

API_HOST = "api.deadlock-api.com"
RAW_DIR = PROJECT_DIR / "data" / "raw"
API_DIR = RAW_DIR / "deadlock_api"
HEROES_FILE = RAW_DIR / "heroes.json"
PLAYERS_FILE = API_DIR / "match_players.csv"
STATUS_FILE = API_DIR / "match_status.csv"
NAMES_FILE = API_DIR / "steam_names.csv"

# Deadlock's internal team numbers.
SIDE_NAMES = {0: "amber", 1: "sapphire"}

PLAYER_FIELDS = ["account_id", "team", "hero_id", "player_slot", "kills", "deaths", "assists", "net_worth",
                 "last_hits", "denies", "level", "assigned_lane", "abandon_match_time_s"]
# Taken from the player's last stats snapshot (end of the game).
END_STATS = ["player_damage", "player_damage_taken", "player_healing", "teammate_healing", "neutral_damage",
             "boss_damage", "creep_kills", "shots_hit", "shots_missed", "headshot_kills"]
CSV_COLUMNS = ["match_id", "start_time", "duration_s", "winning_team", "side", "hero", "won"] + PLAYER_FIELDS + END_STATS


def hero_name_lookup(refresh: bool = False) -> dict[int, str]:
    """{hero_id: hero name}. Downloaded once and cached in data/raw/heroes.json."""
    if refresh or not HEROES_FILE.exists():
        client = PoliteClient(API_HOST, min_interval_s=1)
        heroes = client.get_json("/v1/assets/heroes", {"only_active": "false"})
        slim = [{"id": h["id"], "name": h["name"], "class_name": h.get("class_name")} for h in heroes]
        HEROES_FILE.parent.mkdir(parents=True, exist_ok=True)
        HEROES_FILE.write_text(json.dumps(slim, indent=1), encoding="utf-8")
    return {h["id"]: h["name"] for h in json.loads(HEROES_FILE.read_text(encoding="utf-8"))}


def player_rows(metadata: dict, heroes: dict[int, str]) -> list[dict]:
    info = metadata["match_info"]
    rows = []
    for p in info["players"]:
        end = p["stats"][-1] if p.get("stats") else {}
        rows.append(
            {
                "match_id": info["match_id"],
                "start_time": info.get("start_time"),
                "duration_s": info.get("duration_s"),
                "winning_team": info.get("winning_team"),
                "side": SIDE_NAMES.get(p.get("team"), ""),
                "hero": heroes.get(p.get("hero_id"), ""),
                "won": int(p.get("team") == info.get("winning_team")),
                **{k: p.get(k) for k in PLAYER_FIELDS},
                **{k: end.get(k) for k in END_STATS},
            }
        )
    return rows


def done_match_ids() -> set[int]:
    if not STATUS_FILE.exists():
        return set()
    return set(pd.read_csv(STATUS_FILE)["match_id"].astype(int))


def append_csv(path, rows: list[dict], columns: list[str]) -> None:
    new_file = not path.exists()
    with path.open("a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=columns)
        if new_file:
            writer.writeheader()
        writer.writerows(rows)


def wanted_match_ids(scope: str) -> list[int]:
    maps = pd.read_csv(PROJECT_DIR / "data" / "processed" / "maps.csv")
    maps = maps[maps["match_id"].notna()]
    if scope == "dlns-teams":
        dlns = maps[maps["is_dlns"]]
        teams = set(dlns["team1"]) | set(dlns["team2"])
        maps = maps[maps["team1"].isin(teams) | maps["team2"].isin(teams)]
    return sorted(set(maps["match_id"].astype("int64")))


def fetch_matches(scope: str) -> None:
    heroes = hero_name_lookup()
    API_DIR.mkdir(parents=True, exist_ok=True)
    todo = [m for m in wanted_match_ids(scope) if m not in done_match_ids()]
    print(f"{len(todo)} match ids to fetch")
    client = PoliteClient(API_HOST, min_interval_s=0.5)
    for i, match_id in enumerate(todo, 1):
        try:
            # disable_steam: only use the API's cache/S3 copy, never spend its tiny Steam budget.
            meta = client.get_json(f"/v1/matches/{match_id}/metadata", {"disable_steam": "true"})
            append_csv(PLAYERS_FILE, player_rows(meta, heroes), CSV_COLUMNS)
            status = "ok"
        except HttpError as err:
            status = f"http_{err.status}"
        except (ValueError, KeyError) as err:
            status = f"bad_data_{type(err).__name__}"
        append_csv(STATUS_FILE, [{"match_id": match_id, "status": status}], ["match_id", "status"])
        if i % 50 == 0 or i == len(todo):
            print(f"  {i}/{len(todo)}")


def fetch_steam_names() -> None:
    """Current Steam display names, to make account ids readable (names can change!)."""
    accounts = sorted(set(pd.read_csv(PLAYERS_FILE)["account_id"].dropna().astype("int64")))
    client = PoliteClient(API_HOST, min_interval_s=1)
    rows = []
    for start in range(0, len(accounts), 500):
        batch = accounts[start : start + 500]
        profiles = client.get_json("/v1/players/steam", {"account_ids": ",".join(map(str, batch))})
        rows += [{"account_id": p.get("account_id"), "steam_name": p.get("personaname")} for p in profiles]
    pd.DataFrame(rows).to_csv(NAMES_FILE, index=False)
    print(f"Saved {len(rows)} Steam names")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--scope", choices=["dlns-teams", "all"], default="dlns-teams")
    args = parser.parse_args()
    fetch_matches(args.scope)
    fetch_steam_names()
    status = pd.read_csv(STATUS_FILE)["status"].value_counts()
    print("Match fetch results:", status.to_dict())


if __name__ == "__main__":
    main()
