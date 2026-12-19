"""Step 4: build the model-ready dataset.

Input:  data/processed/maps.csv                    (parse_liquipedia.py)
        data/raw/deadlock_api/match_players.csv    (deadlock_api.py, optional)
        data/raw/deadlock_api/steam_names.csv      (deadlock_api.py, optional)
Output (data/processed/):
    model_dataset.csv   one row per pro map: pre-match features + target `team1_win`
    map_players.csv     one row per player per map, linked to the Liquipedia team names
    dlns_teams.csv      latest rating/form/lineup of every team that played Night Shift
    dlns_players.csv    every Steam account that played a Night Shift map

Team order is randomised (seeded) so that `team1` is not always the higher seed:
in the raw Liquipedia data team 1 wins about 61% of maps.

Run from the project folder:  python src/build_dataset.py
"""

from __future__ import annotations

import re

import numpy as np
import pandas as pd

from features import MatchHistory, PlayerGame, TeamSide
from http_client import PROJECT_DIR

PROCESSED = PROJECT_DIR / "data" / "processed"
API_DIR = PROJECT_DIR / "data" / "raw" / "deadlock_api"
SEED = 42
MIN_HERO_OVERLAP = 4  # of 6 heroes must agree before we trust a Liquipedia match id
SIDES = {0: "amber", 1: "sapphire"}


def hero_column(hero: str) -> str:
    return "hero_" + re.sub(r"[^a-z0-9]+", "_", hero.lower().replace("&", "and")).strip("_")


def load_maps() -> pd.DataFrame:
    maps = pd.read_csv(PROCESSED / "maps.csv")
    maps["when"] = pd.to_datetime(maps["datetime_utc"], utc=True)
    maps["match_id"] = maps["match_id"].astype("Int64")
    for t in (1, 2):
        cols = [f"t{t}_hero{i}" for i in range(1, 7)]
        maps[f"t{t}_heroes"] = maps[cols].apply(lambda r: [h for h in r if isinstance(h, str)], axis=1)
    return maps.sort_values(["when", "page", "bracket_key", "map_number"], kind="stable").reset_index(drop=True)


def link_player_stats(maps: pd.DataFrame) -> dict[str, dict]:
    """For each map with a usable Deadlock match: who played for team 1/2 and their stats.

    The Liquipedia `match_id` is typed in by volunteers, so we check it:
    the API's winning side must agree with the Liquipedia winner, and the heroes must
    mostly match. When Liquipedia has no draft, the API's heroes fill it in.
    """
    players_file = API_DIR / "match_players.csv"
    if not players_file.exists():
        print("No Deadlock API data found; building without player stats.")
        return {}
    api = pd.read_csv(players_file).drop_duplicates(["match_id", "account_id"])
    api_by_match = {mid: g for mid, g in api.groupby("match_id")}

    links: dict[str, dict] = {}
    for row in maps[maps["match_id"].notna()].itertuples():
        g = api_by_match.get(int(row.match_id))
        if g is None or g["team"].nunique() != 2:
            continue
        winning_team = int(g["winning_team"].iloc[0])
        team1_api = winning_team if row.winner == 1 else 1 - winning_team
        t1 = g[g["team"] == team1_api].sort_values("player_slot")
        t2 = g[g["team"] != team1_api].sort_values("player_slot")

        if row.t1_heroes:  # validate against the Liquipedia draft
            overlap = len(set(row.t1_heroes) & set(t1["hero"])) + len(set(row.t2_heroes) & set(t2["hero"]))
            if overlap < 2 * MIN_HERO_OVERLAP:
                continue
        else:  # no draft to compare: at least the date must be close
            api_time = pd.Timestamp(int(g["start_time"].iloc[0]), unit="s", tz="UTC")
            max_days = 30 if row.date_from_tournament else 4
            if abs((api_time - row.when).days) > max_days:
                continue

        stats = {}
        for p in g.itertuples():
            minutes = max(p.duration_s / 60, 1)
            stats[int(p.account_id)] = PlayerGame(
                won=int(p.won),
                kda=(p.kills + p.assists) / max(p.deaths, 1),
                nw_per_min=p.net_worth / minutes,
                dmg_per_min=(p.player_damage or 0) / minutes,
            )
        links[row.map_uid] = {
            "match_id": int(row.match_id),
            "team1_side": SIDES[team1_api],
            "t1_players": [int(a) for a in t1["account_id"]],
            "t2_players": [int(a) for a in t2["account_id"]],
            "t1_heroes": list(t1["hero"]),
            "t2_heroes": list(t2["hero"]),
            "stats": stats,
        }

    # A match id typed on two different maps can only belong to one of them.
    counts = pd.Series([v["match_id"] for v in links.values()]).value_counts()
    duplicated = set(counts[counts > 1].index)
    links = {k: v for k, v in links.items() if v["match_id"] not in duplicated}
    print(f"Linked Deadlock API stats to {len(links)} maps")
    return links


def replay(maps: pd.DataFrame, links: dict[str, dict], seed: int = SEED) -> tuple[pd.DataFrame, MatchHistory]:
    """Walk through all maps in time order: features first, then learn from the result."""
    rng = np.random.default_rng(seed)
    history = MatchHistory()
    rows = []
    for row in maps.itertuples():
        link = links.get(row.map_uid, {})
        heroes = {1: row.t1_heroes or link.get("t1_heroes", []), 2: row.t2_heroes or link.get("t2_heroes", [])}
        draft_source = "liquipedia" if row.t1_heroes else ("deadlock_api" if link else "")
        side1 = TeamSide(row.team1, heroes[1], link.get("t1_players", []))
        side2 = TeamSide(row.team2, heroes[2], link.get("t2_players", []))
        team1_won = int(row.winner == 1)
        side_of_team1 = link.get("team1_side") or row.team1_side
        side_of_team1 = side_of_team1 if isinstance(side_of_team1, str) and side_of_team1 else None

        # Randomise which team is called "team1" in the dataset.
        swapped = bool(rng.random() < 0.5)
        a, b = (side2, side1) if swapped else (side1, side2)
        a_won = 1 - team1_won if swapped else team1_won
        a_side = {"amber": "sapphire", "sapphire": "amber"}[side_of_team1] if swapped and side_of_team1 else side_of_team1

        when = row.when.to_pydatetime()
        feats = history.features(a, b, when)
        rows.append(
            {
                "map_uid": row.map_uid,
                "series_uid": row.series_uid,
                "match_id": row.match_id,
                "datetime_utc": row.datetime_utc,
                "tournament": row.tournament,
                "is_dlns": row.is_dlns,
                "tier": row.tier,
                "bestof": row.bestof,
                "map_number": row.map_number,
                "team1": a.team,
                "team2": b.team,
                "swapped": swapped,
                "has_draft": bool(a.heroes and b.heroes),
                "draft_source": draft_source,
                "has_player_stats": bool(link),
                "t1_heroes": ";".join(a.heroes),
                "t2_heroes": ";".join(b.heroes),
                "t1_is_amber": {"amber": 1, "sapphire": 0}.get(a_side, np.nan),
                **feats,
                "team1_win": a_won,
            }
        )
        history.update(side1, side2, when, team1_won, link.get("stats"))
    return pd.DataFrame(rows), history


def add_hero_columns(dataset: pd.DataFrame, heroes: list[str]) -> pd.DataFrame:
    """One column per hero: +1 if team 1 picked it, -1 if team 2 did, 0 otherwise."""
    cols = {}
    t1 = dataset["t1_heroes"].str.split(";")
    t2 = dataset["t2_heroes"].str.split(";")
    for hero in heroes:
        cols[hero_column(hero)] = t1.map(lambda hs: hero in hs).astype(int) - t2.map(lambda hs: hero in hs).astype(int)
    target = dataset.pop("team1_win")
    return pd.concat([dataset, pd.DataFrame(cols, index=dataset.index), target], axis=1)


def player_table(maps: pd.DataFrame, links: dict[str, dict]) -> pd.DataFrame:
    players_file = API_DIR / "match_players.csv"
    if not links:
        return pd.DataFrame()
    api = pd.read_csv(players_file).drop_duplicates(["match_id", "account_id"])
    info = maps.set_index("map_uid")
    rows = []
    for map_uid, link in links.items():
        m = info.loc[map_uid]
        for team_no, team, opponent in ((1, m.team1, m.team2), (2, m.team2, m.team1)):
            for account_id in link[f"t{team_no}_players"]:
                rows.append({"map_uid": map_uid, "match_id": link["match_id"], "datetime_utc": m.datetime_utc,
                             "tournament": m.tournament, "is_dlns": m.is_dlns, "team": team,
                             "opponent": opponent, "account_id": account_id})
    table = pd.DataFrame(rows).merge(api.drop(columns=["start_time", "winning_team", "team"]),
                                     on=["match_id", "account_id"], how="left")
    names_file = API_DIR / "steam_names.csv"
    if names_file.exists():
        table = table.merge(pd.read_csv(names_file).drop_duplicates("account_id"), on="account_id", how="left")
    return table.sort_values(["datetime_utc", "map_uid", "team"]).reset_index(drop=True)


def dlns_summaries(dataset: pd.DataFrame, history: MatchHistory, players: pd.DataFrame):
    dl = dataset[dataset["is_dlns"]]
    long = pd.concat([
        dl[["team1", "team1_win", "datetime_utc"]].set_axis(["team", "won", "datetime_utc"], axis=1),
        dl[["team2", "team1_win", "datetime_utc"]].assign(team1_win=lambda d: 1 - d["team1_win"])
        .set_axis(["team", "won", "datetime_utc"], axis=1),
    ])
    names = {}
    if not players.empty and "steam_name" in players:
        names = players.dropna(subset=["steam_name"]).drop_duplicates("account_id", keep="last") \
            .set_index("account_id")["steam_name"].to_dict()
    teams = long.groupby("team").agg(dlns_maps=("won", "size"), dlns_win_rate=("won", "mean"),
                                     first_dlns=("datetime_utc", "min"), last_dlns=("datetime_utc", "max"))
    teams["elo"] = [history.elo[t] for t in teams.index]
    teams["pro_maps"] = [len(history.team_results[t]) for t in teams.index]
    teams["last_played"] = [history.last_played.get(t) for t in teams.index]
    teams["last_lineup_ids"] = [";".join(map(str, history.last_lineup.get(t, []))) for t in teams.index]
    teams["last_lineup_names"] = [";".join(str(names.get(a, a)) for a in history.last_lineup.get(t, []))
                                  for t in teams.index]
    teams = teams.sort_values("elo", ascending=False).reset_index()

    dlns_players = pd.DataFrame()
    if not players.empty:
        p = players[players["is_dlns"]]
        dlns_players = p.groupby("account_id").agg(
            steam_name=("steam_name", "last") if "steam_name" in p else ("account_id", "first"),
            dlns_maps=("map_uid", "nunique"), dlns_win_rate=("won", "mean"),
            teams=("team", lambda s: ";".join(dict.fromkeys(s))), last_team=("team", "last"),
            heroes=("hero", lambda s: ";".join(s.value_counts().index[:5])),
        ).sort_values("dlns_maps", ascending=False).reset_index()
    return teams, dlns_players


def main() -> None:
    maps = load_maps()
    links = link_player_stats(maps)
    dataset, history = replay(maps, links)

    all_heroes = sorted(set(h for col in ("t1_heroes", "t2_heroes") for hs in dataset[col].str.split(";") for h in hs if h))
    dataset = add_hero_columns(dataset, all_heroes)
    players = player_table(maps, links)
    teams, dlns_players = dlns_summaries(dataset, history, players)

    dataset.to_csv(PROCESSED / "model_dataset.csv", index=False)
    players.to_csv(PROCESSED / "map_players.csv", index=False)
    teams.to_csv(PROCESSED / "dlns_teams.csv", index=False)
    dlns_players.to_csv(PROCESSED / "dlns_players.csv", index=False)

    dl = dataset[dataset["is_dlns"]]
    print(f"model_dataset.csv: {len(dataset)} maps x {dataset.shape[1]} columns "
          f"({dataset['has_draft'].sum()} with draft, {dataset['has_player_stats'].sum()} with player stats)")
    print(f"  Night Shift maps: {len(dl)} ({dl['has_draft'].sum()} with draft, {dl['has_player_stats'].sum()} with player stats)")
    print(f"  team1 win rate after shuffling: {dataset['team1_win'].mean():.3f}")
    print(f"map_players.csv: {len(players)} rows | dlns_teams.csv: {len(teams)} | dlns_players.csv: {len(dlns_players)}")


if __name__ == "__main__":
    main()
