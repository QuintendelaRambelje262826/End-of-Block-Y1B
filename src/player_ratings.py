"""An Elo rating for every PLAYER instead of every team name.

Rosters in Deadlock move to a new team name all the time. A rating per team name then starts from zero, although the
people are the same. So we rate the people:

    strength of a team    the average rating of its six players
    chance to win         1 / (1 + 10 ** (-(strength 1 - strength 2) / 400)), the Elo formula from chess
    after a game          every winner gains K * (1 - the chance the winners had), every loser loses the same

Two kinds of games count: the pro maps, and the private games of pro players (mostly scrims, see private_games.py).

No looking into the future: all games are on one timeline. A game is predicted at its START, and a result only counts
after the game has ENDED.
"""

from __future__ import annotations

from collections import defaultdict

import pandas as pd

from deadlock_api import API_DIR, hero_name_lookup
from http_client import PROJECT_DIR
from private_games import GAMES_DIR

PROCESSED = PROJECT_DIR / "data" / "processed"
START_RATING = 1500
K = 48  # how fast a rating changes. Anything from 40 to 80 scores the same on the backtest
MIN_PRO_PLAYERS = 5  # a private game counts when both teams have at least this many pro players
UNSURE = pd.Timedelta(days=2)  # Liquipedia's own times can be this wrong


def chance(strength1: float, strength2: float) -> float:
    """The chance that team 1 wins. 100 points stronger = 64%, 200 points stronger = 76%."""
    return 1 / (1 + 10 ** ((strength2 - strength1) / 400))


class PlayerRatings:
    def __init__(self) -> None:
        self.rating: dict = defaultdict(lambda: START_RATING)  # Steam account id -> rating
        self.last_lineup: dict[str, list] = {}  # team name -> the players of its last known map

    def lineup(self, team: str) -> list:
        """The last known players of a team. If we never saw any, the team name gets a rating of its own."""
        return self.last_lineup.get(team, [team])

    def strength(self, players: list) -> float:
        return sum(self.rating[player] for player in players) / len(players)

    def learn(self, winners: list, losers: list, weight: float = 1) -> None:
        change = weight * K * (1 - chance(self.strength(winners), self.strength(losers)))
        for player in winners:
            self.rating[player] += change
        for player in losers:
            self.rating[player] -= change


def load_pro_maps() -> pd.DataFrame:
    """Every pro map: start, end, who won, and per team the name, the players and the heroes.

    The Deadlock API gives the real start and the players. When a map is not in the API, `players1` and `players2`
    are None and we only have the time on Liquipedia, which can be hours too early or too late. Such a map is
    predicted with what we knew two days before that time, and its result counts from two days after it.
    """
    maps = pd.read_csv(PROCESSED / "model_dataset.csv",
                       usecols=["map_uid", "datetime_utc", "team1", "team2", "t1_heroes", "t2_heroes", "team1_win"])
    players = pd.read_csv(PROCESSED / "map_players.csv", usecols=["map_uid", "match_id", "team", "account_id"])
    times = pd.read_csv(API_DIR / "match_players.csv", usecols=["match_id", "start_time", "duration_s"])

    times = players[["map_uid", "match_id"]].drop_duplicates().merge(times.drop_duplicates("match_id"), on="match_id")
    maps = maps.merge(times, on="map_uid", how="left")
    listed = pd.to_datetime(maps["datetime_utc"], utc=True)
    start = pd.to_datetime(maps["start_time"], unit="s", utc=True)
    maps["start"] = start.fillna(listed - UNSURE)
    maps["end"] = (start + pd.to_timedelta(maps["duration_s"], unit="s")).fillna(listed + UNSURE)

    lineups = players.groupby(["map_uid", "team"])["account_id"].apply(list).to_dict()
    hero_ids = {name: hero_id for hero_id, name in hero_name_lookup().items()}
    for side in (1, 2):
        maps[f"players{side}"] = [lineups.get(key) for key in zip(maps["map_uid"], maps[f"team{side}"])]
        maps[f"heroes{side}"] = [[hero_ids[name] for name in names.split(";") if name in hero_ids]
                                 for names in maps[f"t{side}_heroes"].fillna("")]
    return maps[["map_uid", "start", "end", "team1", "team2", "players1", "players2", "heroes1", "heroes2", "team1_win"]]


def load_private_games() -> pd.DataFrame:
    """The private games between pro players that are not one of the pro maps. Same columns, but without team names.

    A pro is somebody who has played a pro map. On the day of a scrim nobody knows who becomes a pro later, so a game
    only counts from the moment that 5 players of both teams have started a pro map. That moment is then its `end`.
    """
    pros = pd.read_csv(PROCESSED / "map_players.csv", usecols=["match_id", "account_id"])
    times = pd.read_csv(API_DIR / "match_players.csv", usecols=["match_id", "start_time"]).drop_duplicates("match_id")
    first_pro_map = pros.merge(times, on="match_id").groupby("account_id")["start_time"].min()

    games = pd.concat(pd.read_csv(file) for file in sorted(GAMES_DIR.glob("*.csv")))
    games = games[~games["match_id"].isin(pros["match_id"])]
    games = games[games.groupby(["match_id", "team"])["account_id"].transform("size") == 6]
    games["start"] = pd.to_datetime(games["start_time"], utc=True)
    games["end"] = games["start"] + pd.to_timedelta(games["duration_s"], unit="s")
    games["pro_since"] = pd.to_datetime(games["account_id"].map(first_pro_map), unit="s", utc=True)

    teams = games.sort_values("pro_since").groupby(["match_id", "start", "end", "team"]).agg(
        players=("account_id", list), heroes=("hero_id", list), won=("won", "max"),
        known_since=("pro_since", lambda dates: dates.iloc[MIN_PRO_PLAYERS - 1]))
    teams = teams.dropna(subset="known_since")  # empty when a team has fewer than 5 pros
    amber, sapphire = (teams.xs(side, level="team").reset_index() for side in ("Team0", "Team1"))
    games = amber.merge(sapphire, on=["match_id", "start", "end"], suffixes=("1", "2"))
    games["end"] = games[["end", "known_since1", "known_since2"]].max(axis=1)
    games = games.rename(columns={"match_id": "map_uid", "won1": "team1_win"})
    return games.drop(columns=["known_since1", "known_since2", "won2"])


def replay(games: pd.DataFrame) -> tuple[pd.DataFrame, PlayerRatings]:
    """Play all games again in the order in which they really happened.

    Returns the ratings after the last game, and for every game the strength of both teams at its start:
        strength1, strength2    with the players who really play. Known when the map starts, just like the heroes
        site1, site2            with the players of the team's last known map. The site only gets team names, so this
                                is what it can do
    With an extra column `weight` in `games`, a game can count for more or less than one game.
    """
    LEARN, PREDICT = 0, 1  # when one game ends at the moment another one starts, learn first
    timeline = [(game.start, PREDICT, game) for game in games.itertuples()]
    timeline += [(game.end, LEARN, game) for game in games.itertuples()]
    timeline.sort(key=lambda event: event[:2])

    ratings = PlayerRatings()
    strengths = []
    for _, what, game in timeline:
        last1, last2 = ratings.lineup(game.team1), ratings.lineup(game.team2)
        players1, players2 = game.players1 or last1, game.players2 or last2
        if what == PREDICT:
            strengths.append([game.map_uid] + [ratings.strength(p) for p in (players1, players2, last1, last2)])
            continue
        winners, losers = (players1, players2) if game.team1_win else (players2, players1)
        ratings.learn(winners, losers, getattr(game, "weight", 1))
        if isinstance(game.team1, str):  # private games have no team names
            ratings.last_lineup[game.team1], ratings.last_lineup[game.team2] = players1, players2
    columns = ["map_uid", "strength1", "strength2", "site1", "site2"]
    return pd.DataFrame(strengths, columns=columns).set_index("map_uid"), ratings
