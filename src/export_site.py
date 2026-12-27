"""After build_model.py: write the two files that the site needs, in the formats of web/data/README.md.

    data/site/export.json          the teams, the players and all Night Shift matches, for `pnpm import-data`
    data/site/model-export.json    the track record, and what the site would have said about each of its maps

Run from the project folder:  uv run python src/export_site.py
"""

from __future__ import annotations

import json
import re

import pandas as pd

import evaluation
from build_model import MODEL_FILE, maps_in_file, site_test, team_id
from deadlock_api import NAMES_FILE, hero_name_lookup
from hero_stats import draft_points, load_hero_points
from http_client import PROJECT_DIR
from player_ratings import PROCESSED, chance, load_pro_maps

SITE_DIR = PROJECT_DIR / "data" / "site"
STEAM64 = 76561197960265728  # Steam64 id = account id + this number

# who bans and picks when: 1 is the team that begins (DEFAULT_ORDERS in web/lib/draft.ts)
AFTER_FIRST_BANS = "pick1 pick2 pick2 pick1 pick1 pick2 ban2 ban1 pick2 pick1 pick1 pick2 pick2 pick1"
DRAFT_ORDERS = {2: f"ban1 ban2 {AFTER_FIRST_BANS}".split(), 3: f"ban1 ban2 ban1 ban2 {AFTER_FIRST_BANS}".split()}


def event_names(event: str) -> tuple[str, str]:
    """The name and the division of an event: '69/EU' -> ('Shift #69', 'EU').

    APAC counts its own Shifts, so there we write 'APAC Shift #7'. In the Open, teams from EU and NA played each other.
    """
    name, _, division = event.partition("/")
    if name.isdigit():
        return f"APAC Shift #{name}" if division == "APAC" else f"Shift #{name}", division
    return f"Night Shift {name}", division or "EU and NA"


def round_name(event: str, stage: str, rounds_left: int) -> str:
    """The round of a match, from its place in the bracket. Liquipedia only has names for the newest events."""
    if stage.startswith("Group"):
        return stage.replace("Group", "group")
    weekly = event[0].isdigit()
    return (["final", "challenger match", "qualifier"] if weekly else ["final", "semifinal"])[rounds_left]


def load_matches() -> tuple[pd.DataFrame, pd.DataFrame]:
    """All Night Shift matches (one row per series) with everything that the site shows, and all their maps."""
    matches = pd.read_csv(PROCESSED / "series.csv").query("is_dlns").set_index("series_uid")
    maps = pd.read_csv(PROCESSED / "maps.csv", low_memory=False).query("is_dlns").set_index("map_uid")

    events = matches["tournament"].str.removeprefix("Deadlock Night Shift/")
    stages = matches["stage"].fillna("Playoffs")
    rounds = matches["bracket_key"].str[1].astype(int)  # R2M1 is round 2, match 1
    rounds_left = rounds.groupby([events, stages]).transform("max") - rounds
    matches["id"] = [team_id(f"{event} {stage} {key}") for event, stage, key in zip(events, stages, matches["bracket_key"])]
    matches["shift"], matches["division"] = zip(*events.map(event_names))
    matches["round"] = [round_name(*match) for match in zip(events, stages, rounds_left)]

    pro_maps = load_pro_maps().set_index("map_uid")
    real_start = pro_maps["start"][pro_maps["players1"].notna()].groupby(maps["series_uid"]).min()
    matches["start"] = real_start.reindex(matches.index).fillna(pd.to_datetime(matches["datetime_utc"], utc=True))

    # some times on Liquipedia are wrong: in a weekly event no round starts after the next one
    weekly = matches[events.str[0].str.isdigit()].sort_values("bracket_key", ascending=False)
    matches.loc[weekly.index, "start"] = weekly.groupby("tournament")["start"].cummin()
    return matches.sort_values(["start", "id"]), maps


def draft_steps(game: dict, hero_ids: dict[str, int]) -> list[dict]:
    """The whole draft of a map, step by step. Empty when Liquipedia doesn't have all the picks and bans.

    Liquipedia lists the heroes of a team in the order in which they were picked, but it doesn't say who began. With two
    bans the data fits best when the Amber team begins. With three bans we can't tell, so there it is a guess.
    """
    heroes = {f"pick{side}": [game[f"t{side}_hero{n}"] for n in range(1, 7)] for side in (1, 2)}
    heroes |= {f"ban{side}": str(game[f"t{side}_bans"]).split(";") for side in (1, 2)}
    order = DRAFT_ORDERS.get(len(heroes["ban1"]), [])
    if len(order) != sum(hero in hero_ids for names in heroes.values() for hero in names):
        return []

    begins = 2 if game["team2_side"] == "amber" else 1
    steps = []
    for number, step in enumerate(order, start=1):
        action, team = step[:-1], begins if step[-1] == "1" else 3 - begins
        steps.append({"step": number, "team": team, "action": action, "heroId": hero_ids[heroes[f"{action}{team}"].pop(0)]})
    return steps


def match_list(matches: pd.DataFrame, maps: pd.DataFrame, hero_ids: dict[str, int]) -> list[dict]:
    """The matches for the site. The best of comes from the score, because it is wrong on two pages of Liquipedia."""
    games = {series_uid: [] for series_uid in matches.index}
    for game in maps.to_dict("records"):
        steps = draft_steps(game, hero_ids)
        if len({step["heroId"] for step in steps}) < len(steps):
            steps = []  # a mistake on Liquipedia: a hero can't be in a draft twice, and the site refuses it
        games[game["series_uid"]].append({"mapNumber": game["map_number"], "format": "3-ban" if len(steps) == 18 else "2-ban",
                                          "steps": steps, "winner": game["winner"]})
    return [{
        "id": match.id, "start": match.start.isoformat(), "division": match.division, "shift": match.shift, "round": match.round,
        "bestOf": 2 * max(match.team1_score, match.team2_score) - 1,
        "team1Id": team_id(match.team1), "team2Id": team_id(match.team2), "score": [match.team1_score, match.team2_score],
        "maps": games[match.Index],
    } for match in matches.itertuples()]


def possible_codes(name: str) -> list[str]:
    """Short codes for a team, the nicest one first: NTMR -> NTMR, Melee Creeps -> MC, Cloud9 -> C9, Leviathan -> LEV."""
    words = re.findall(r"[A-Z]+|[0-9]+", name.split(" (")[0].upper().replace("'", ""))
    letters, first_letters = "".join(words), "".join(word[0] for word in words)
    codes = [letters, first_letters, letters[:3], letters[:4], letters[:5]] + [f"{letters[:3]}{n}" for n in range(2, 100)]
    return [code for code in codes if 2 <= len(code) <= 5]


def team_list(matches: pd.DataFrame) -> list[dict]:
    """Every team that ever played a Night Shift match, the oldest first. So a new team never takes the code of an old one."""
    teams = {}
    for match in matches.itertuples():
        for name in (match.team1, match.team2):
            if name not in teams:
                taken = {team["code"] for team in teams.values()}
                code = next(code for code in possible_codes(name) if code not in taken)
                teams[name] = {"id": team_id(name), "name": name, "code": code}
            if match.division in ("EU", "NA", "APAC"):
                teams[name]["division"] = match.division
    return list(teams.values())


def player_list() -> list[dict]:
    """The last line-up of every team. Somebody who changed teams is only listed at the newest one."""
    names = pd.read_csv(NAMES_FILE, index_col="account_id", keep_default_na=False)["steam_name"]
    teams = pd.read_csv(PROCESSED / "dlns_teams.csv").dropna(subset="last_lineup_ids").sort_values("last_played")
    newest_team = {}
    for team in teams.itertuples():
        for player in team.last_lineup_ids.split(";"):
            newest_team[int(player)] = team_id(team.team)
    return [{"name": names[player], "teamId": team, "steamId": str(STEAM64 + player)} for player, team in newest_team.items()]


def tested_maps(maps: pd.DataFrame) -> list[dict]:
    """The maps of the track record, with what our file knew about both teams one day before (`site`, `maps`, `meetings`)."""
    data = evaluation.load_data()
    strengths = pd.read_csv(PROCESSED / "strengths.csv", index_col="map_uid")
    known = maps_in_file(data).join(strengths).join(data.set_index("map_uid")["swapped"])
    known = known.join(load_pro_maps().set_index("map_uid")[["start", "heroes1", "heroes2"]])

    # our dataset shuffles team 1 and team 2: shuffle back to the order on the match page
    other_way = known.rename(columns={f"{name}{side}": f"{name}{3 - side}" for name in ("site", "maps", "heroes") for side in (1, 2)})
    known = pd.concat([known[~known["swapped"]], other_way[known["swapped"]]])
    return maps.join(known).loc[site_test(data, strengths).index].to_dict("records")


def model_export(matches: pd.DataFrame, maps: pd.DataFrame, hero_ids: dict[str, int]) -> dict:
    """The track record, and for each of its maps the chance of team 1 before the draft and after every step."""
    hero_points = load_hero_points()
    tested = []
    for game in tested_maps(maps):
        match = matches.loc[game["series_uid"]]
        picks = [{"team": team, "action": "pick", "heroId": hero} for team in (1, 2) for hero in game[f"heroes{team}"]]
        steps = draft_steps(game, hero_ids) or picks

        points = {1: game["site1"], 2: game["site2"]}
        day = game["start"].tz_localize(None).normalize()
        curve = [chance(points[1], points[2])]
        for step in steps:
            if step["action"] == "pick":
                points[step["team"]] += draft_points(hero_points, day, [step["heroId"]])
            curve.append(chance(points[1], points[2]))
        tested.append({
            "matchId": match["id"], "team1Id": team_id(match["team1"]), "team2Id": team_id(match["team2"]),
            "mapNumber": game["map_number"], "heroIds": [step["heroId"] for step in steps],
            "curve": [round(p, 4) for p in curve], "baseReasons": [], "inTestSet": True,
            "dataCounts": {"team1Maps": game["maps1"], "team2Maps": game["maps2"], "meetings": game["meetings"]},
        })
    model = json.loads(MODEL_FILE.read_text(encoding="utf-8"))
    return {"modelVersion": model["modelVersion"], "trackRecord": model["trackRecord"], "maps": tested}


def main() -> None:
    matches, maps = load_matches()
    hero_ids = {name: hero_id for hero_id, name in hero_name_lookup().items()}
    export = {"teams": team_list(matches), "players": player_list(), "matches": match_list(matches, maps, hero_ids)}
    model = model_export(matches, maps, hero_ids)
    SITE_DIR.mkdir(exist_ok=True)
    for file, content in (("export.json", export), ("model-export.json", model)):
        (SITE_DIR / file).write_text(json.dumps(content, ensure_ascii=False), encoding="utf-8")
    drafts = sum(bool(game["steps"]) for match in export["matches"] for game in match["maps"])
    print(f"Saved {len(export['teams'])} teams, {len(export['players'])} players, {len(export['matches'])} matches with "
          f"{drafts} drafts, and our chances for {len(model['maps'])} maps")


if __name__ == "__main__":
    main()
