"""Step 7, after build_model.py: write the two files that the site needs, in the formats of web/data/README.md.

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
from deadlock_api import API_DIR, NAMES_FILE, hero_name_lookup
from hero_stats import draft_points, load_hero_points
from http_client import PROJECT_DIR
from player_ratings import PROCESSED, chance, load_pro_maps

SITE_DIR = PROJECT_DIR / "data" / "site"
OUR_NAMES_FILE = PROJECT_DIR / "data" / "player_names.csv"
STEAM64 = 76561197960265728  # Steam64 id = account id + this number
HERO_COLUMNS = [f"t{{}}_hero{n}" for n in range(1, 7)] + ["t{}_bans"]
HOUR, DAY, WEEK = pd.Timedelta(hours=1), pd.Timedelta(days=1), pd.Timedelta(days=7)

# who bans and picks when: 1 is the team that begins (DEFAULT_ORDERS in web/lib/draft.ts)
AFTER_FIRST_BANS = "pick1 pick2 pick2 pick1 pick1 pick2 ban2 ban1 pick2 pick1 pick1 pick2 pick2 pick1"
DRAFT_ORDERS = {2: f"ban1 ban2 {AFTER_FIRST_BANS}".split(), 3: f"ban1 ban2 ban1 ban2 {AFTER_FIRST_BANS}".split()}


def event_names(event: str) -> tuple[str, str]:
    """The name and the division of an event: '69/EU' -> ('Shift #69', 'EU'). APAC counts its own Shifts.

    An event without a division stops with an error, until we add it to the list here.
    """
    name, _, division = event.partition("/")
    if name.isdigit():
        return f"APAC Shift #{name}" if division == "APAC" else f"Shift #{name}", division
    return f"Night Shift {name}", division or {"Open": "EU and NA"}[name]


def round_name(event: str, stage: str, listed: str, rounds_left: int) -> str:
    """The name of a round: from Liquipedia, or else from its place in the bracket, because older events have no names."""
    if stage.startswith("Group"):
        return stage.replace("Group", "group")
    if listed and not (listed.startswith("Final") and rounds_left):  # one page calls its first round "Finals"
        return {"Finals": "final", "Challenger": "challenger match"}.get(listed, listed.lower())
    if event[0].isdigit():
        return {0: "final", 1: "challenger match"}.get(rounds_left, "qualifier")
    return {0: "final", 1: "semifinal", 2: "quarterfinal"}.get(rounds_left, "playoffs")


def start_time(listed: pd.Timestamp, round_before: pd.Timestamp, round_after: pd.Timestamp) -> pd.Timestamp:
    """The time on Liquipedia. When it doesn't fit another round of the event: one hour before or after that round."""
    if pd.notna(round_after) and not round_after - WEEK < listed < round_after:
        return round_after - HOUR
    if pd.notna(round_before) and not round_before < listed < round_before + WEEK:
        return round_before + HOUR
    return listed


def swap_teams(table: pd.DataFrame, rows: pd.Series, columns: list[str]) -> pd.DataFrame:
    """Swap the values of team 1 and team 2 in some of the rows. A column is written like "t{}_bans"."""
    other_way = table.rename(columns={column.format(side): column.format(3 - side) for column in columns for side in (1, 2)})
    return pd.concat([table[~rows], other_way[rows]]).loc[table.index]


def load_api_games() -> pd.DataFrame:
    """Every pro game in the Deadlock API: the start, the length, and the side and the heroes of the winners."""
    columns = ["match_id", "start_time", "duration_s", "side", "hero", "won"]
    players = pd.read_csv(API_DIR / "match_players.csv", usecols=columns)
    games = players[players["won"] == 1].groupby("match_id").agg(
        api_start=("start_time", "first"), api_length=("duration_s", "first"),
        api_side=("side", "first"), api_heroes=("hero", set))
    games["api_start"] = pd.to_datetime(games["api_start"], unit="s", utc=True)
    return games


def heroes_are_swapped(game: pd.Series) -> bool:
    """Does Liquipedia have the heroes of the losers under the winners?"""
    listed = set(game[[f"t{game['winner']}_hero{n}" for n in range(1, 7)]].dropna())
    return bool(listed) and isinstance(game["api_heroes"], set) and not listed & game["api_heroes"]


def load_maps(wrong_winners: pd.Index) -> pd.DataFrame:
    """All Night Shift maps, with the mistakes of Liquipedia put right that we can find with the Deadlock API.

    `wrong_winners`: the matches of which the maps have the wrong winner.
    """
    maps = pd.read_csv(PROCESSED / "maps.csv", low_memory=False).query("is_dlns").set_index("map_uid")
    maps["winner"] = maps["winner"].where(~maps["series_uid"].isin(wrong_winners), 3 - maps["winner"])

    # some match ids on Liquipedia belong to another game
    maps = maps.join(load_api_games(), on="match_id")
    checked = maps.index.isin(pd.read_csv(PROCESSED / "map_players.csv", usecols=["map_uid"])["map_uid"])
    same_length = (maps["length_s"] - maps["api_length"]).abs() <= 5
    maps.loc[~(checked | same_length), ["api_start", "api_side", "api_heroes"]] = None

    maps = swap_teams(maps, maps.apply(heroes_are_swapped, axis=1), HERO_COLUMNS)
    listed_side = maps["team1_side"].where(maps["winner"] == 1, maps["team2_side"])
    winner_is_amber = maps["api_side"].fillna(listed_side) == "amber"
    maps["amber"] = maps["winner"].where(winner_is_amber, 3 - maps["winner"])
    return maps


def match_starts(matches: pd.DataFrame, maps: pd.DataFrame) -> pd.Series:
    """The start of every match: the first map of it in the Deadlock API, or else the time on Liquipedia."""
    start = maps.groupby("series_uid")["api_start"].min().reindex(matches.index)
    for match in matches[start.isna()].itertuples():
        same_event = (matches["event"] == match.event) & (matches["stage"] == match.stage)
        round_before = start[same_event & (matches["bracket_round"] < match.bracket_round)].max()
        round_after = start[same_event & (matches["bracket_round"] > match.bracket_round)].min()
        start[match.Index] = start_time(pd.Timestamp(match.datetime_utc), round_before, round_after)
    return start


def finished_matches(matches: pd.DataFrame) -> pd.DataFrame:
    """Give every match a best of that fits its score, because the site uses that to see whether a match is finished.

    With too few wins, a match of the last day is still being played, so we leave it out. An older one was given up: then
    the winner gets the maps that were left.
    """
    wins = matches[["team1_score", "team2_score"]].max(axis=1)
    best_of = matches["bestof"].clip(lower=2 * wins - 1).astype(int)
    needed = (best_of + 1) // 2
    scores = {f"team{side}_score": matches[f"team{side}_score"].where(matches["winner"] != side, needed) for side in (1, 2)}
    older = matches["start"] < matches["start"].max() - DAY
    return matches.assign(bestof=best_of, **scores)[(wins == needed) | older]


def load_matches() -> tuple[pd.DataFrame, pd.DataFrame]:
    """All Night Shift matches (one row per series) with everything that the site shows, and all their maps."""
    matches = pd.read_csv(PROCESSED / "series.csv").query("is_dlns").set_index("series_uid")
    matches["event"] = matches["tournament"].str.removeprefix("Deadlock Night Shift/")
    matches["stage"] = matches["stage"].fillna("Playoffs")
    # R2M1 is the first match of round 2. A match for the third place (RxMTP) and the matches in a group have no fixed place
    in_group = matches["stage"].str.startswith("Group")
    matches["bracket_round"] = pd.to_numeric(matches["bracket_key"].str[1].mask(in_group), errors="coerce")
    rounds_left = matches.groupby(["event", "stage"])["bracket_round"].transform("max") - matches["bracket_round"]

    matches["id"] = [team_id(" ".join(names)) for names in zip(matches["event"], matches["stage"], matches["bracket_key"])]
    matches["shift"], matches["division"] = zip(*matches["event"].map(event_names))
    listed = matches["round"].fillna("")
    matches["round"] = [round_name(*names) for names in zip(matches["event"], matches["stage"], listed, rounds_left)]

    # when the winner has lost the most maps, the winner is right and the maps are wrong: somebody filled in the winner by hand
    won = matches["team1_score"].where(matches["winner"] == 1, matches["team2_score"])
    lost = matches["team2_score"].where(matches["winner"] == 1, matches["team1_score"])
    matches = swap_teams(matches, won < lost, ["team{}_score"])
    maps = load_maps(matches.index[won < lost])

    matches["start"] = match_starts(matches, maps)
    matches = finished_matches(matches).sort_values(["start", "id"])
    return matches, maps[maps["series_uid"].isin(matches.index)]


def draft_steps(game: dict, hero_ids: dict[str, int]) -> list[dict]:
    """The whole draft of a map, step by step. Empty when Liquipedia doesn't have all the picks and bans.

    Liquipedia lists the heroes of a team in the order in which they were picked, but it doesn't say who began. With two
    bans the data fits best when the Amber team begins. With three bans we can't tell, so there it is a guess.
    """
    heroes = {f"pick{side}": [game[f"t{side}_hero{n}"] for n in range(1, 7)] for side in (1, 2)}
    heroes |= {f"ban{side}": str(game[f"t{side}_bans"]).split(";") for side in (1, 2)}
    order = DRAFT_ORDERS.get(len(heroes["ban1"]), [])
    known = {hero for names in heroes.values() for hero in names if hero in hero_ids}
    if len(known) != len(order) or len(heroes["ban1"]) != len(heroes["ban2"]):  # on some maps a hero is listed twice
        return []

    steps = []
    for number, step in enumerate(order, start=1):
        action, team = step[:-1], game["amber"] if step[-1] == "1" else 3 - game["amber"]
        steps.append({"step": number, "team": team, "action": action, "heroId": hero_ids[heroes[f"{action}{team}"].pop(0)]})
    return steps


def only_picks(game: dict, hero_ids: dict[str, int]) -> list[dict]:
    """The picks of a map without their order, for when we don't have the whole draft."""
    heroes = [(team, game[f"t{team}_hero{n}"]) for team in (1, 2) for n in range(1, 7)]
    return [{"team": team, "action": "pick", "heroId": hero_ids[hero]} for team, hero in heroes if hero in hero_ids]


def match_list(matches: pd.DataFrame, maps: pd.DataFrame, hero_ids: dict[str, int]) -> list[dict]:
    """The matches for the site."""
    games = {series_uid: [] for series_uid in matches.index}
    for game in maps.to_dict("records"):
        steps = draft_steps(game, hero_ids)
        games[game["series_uid"]].append({"mapNumber": game["map_number"], "format": "3-ban" if len(steps) == 18 else "2-ban",
                                          "steps": steps, "winner": game["winner"]})
    return [{
        "id": match.id, "start": match.start.isoformat(), "division": match.division, "shift": match.shift,
        "round": match.round, "bestOf": match.bestof, "team1Id": team_id(match.team1), "team2Id": team_id(match.team2),
        "score": [match.team1_score, match.team2_score], "maps": games[match.Index],
    } for match in matches.itertuples()]


def possible_codes(name: str) -> list[str]:
    """Short codes that fit in the badge of a team, the nicest one first: YFP -> YFP, Cloud9 -> C9, Leviathan -> LEV."""
    words = re.findall(r"[A-Z]+|[0-9]+", name.split(" (")[0].upper().replace("'", ""))
    letters, first_letters = "".join(words), "".join(word[0] for word in words)
    codes = [letters, first_letters, letters[:3]] + [f"{letters[0]}{n}" for n in range(2, 100)]
    return [code for code in codes if 2 <= len(code) <= 3]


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
    """The last line-up of every team, without the players who play for another team on the site now.

    Many Steam names are jokes, so we first look in our own list. Some people have two accounts there. Somebody without a
    name is left out.
    """
    names = {}
    for file in (NAMES_FILE, OUR_NAMES_FILE):
        names |= dict(pd.read_csv(file, keep_default_na=False).itertuples(index=False))
    teams = pd.read_csv(PROCESSED / "dlns_teams.csv").dropna(subset="last_lineup_ids")

    played = pd.read_csv(PROCESSED / "map_players.csv", usecols=["match_id", "team", "account_id"]).sort_values("match_id")
    played = played[played["team"].isin(teams["team"])]
    newest_team = dict(zip(played["account_id"].map(names), played["team"]))
    return [{"name": names[player], "teamId": team_id(team.team), "steamId": str(STEAM64 + player)}
            for team in teams.itertuples() for player in map(int, team.last_lineup_ids.split(";"))
            if names.get(player) and newest_team[names[player]] == team.team]


def tested_maps(maps: pd.DataFrame) -> list[dict]:
    """The maps of the track record, with what our file knew about both teams one day before (`site`, `maps`, `meetings`)."""
    data = evaluation.load_data()
    strengths = pd.read_csv(PROCESSED / "strengths.csv", index_col="map_uid")
    known = maps_in_file(data).join(strengths).join(data.set_index("map_uid")["swapped"])
    known = known.join(load_pro_maps().set_index("map_uid")["start"])
    known = swap_teams(known, known["swapped"], ["site{}", "maps{}"])  # back to the order on the match page
    return maps.join(known).loc[site_test(data, strengths).index.intersection(maps.index)].to_dict("records")


def model_export(matches: pd.DataFrame, maps: pd.DataFrame, hero_ids: dict[str, int]) -> dict:
    """The track record, and for each of its maps the chance of team 1 before the draft and after every step."""
    hero_points = load_hero_points()
    tested = []
    for game in tested_maps(maps):
        match = matches.loc[game["series_uid"]]
        steps = draft_steps(game, hero_ids) or only_picks(game, hero_ids)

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

    our_names = set(pd.read_csv(OUR_NAMES_FILE)["account_id"])
    players = {int(player["steamId"]) - STEAM64: player["name"] for player in export["players"]}
    steam_names = [f"{name} ({player})" for player, name in players.items() if player not in our_names]
    print(f"Players who are not in {OUR_NAMES_FILE.name} have their Steam name: {', '.join(steam_names)}")


if __name__ == "__main__":
    main()
