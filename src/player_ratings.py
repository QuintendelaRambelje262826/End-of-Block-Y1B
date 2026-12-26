"""An Elo rating for every PLAYER instead of every team name.

Rosters in Deadlock move to a new team name all the time. A rating per team name then starts from zero, although the
people are the same. So we rate the people:

    strength of a team    the average rating of its best three players
    chance to win         1 / (1 + 10 ** (-(strength 1 - strength 2) / 400)), the Elo formula from chess
    after a map           every winner gains K * (1 - the chance the winners had) points, and every loser loses
                          K * that same number. K is 128 in the first 20 maps of a player, and 32 after that.
                          Everyone also moves 5% of the way towards the strength of their own team.

Iterations 2 and 3 used plain Elo, without the three extra rules. Iteration 4 shows what every rule adds.

No looking into the future: all maps are on one timeline. A map is predicted at its START, and a result only counts
after the map has ENDED.
"""

from __future__ import annotations

from collections import defaultdict

import pandas as pd

from deadlock_api import API_DIR, hero_name_lookup
from http_client import PROJECT_DIR

PROCESSED = PROJECT_DIR / "data" / "processed"
UNSURE = pd.Timedelta(days=2)  # 99% of the times on Liquipedia are less than this wrong
FILE_AGE = pd.Timedelta(days=1)  # our site works with a file (service/model.json) that was made one day before

START_RATING = 1500
K = 32  # how fast a rating changes
K_NEW = 128  # the same for a new player: we don't know them yet, so their first maps have to say a lot
NEW_MAPS = 20  # for this many maps a player is new
BEST = 3  # the strength of a team is the average of its best 3 players
PULL = 0.05  # after every map everyone moves 5% of the way towards the strength of their own team

# The rules of iterations 2 and 3: the same K for everyone, all six players count, and nobody moves towards their team
PLAIN_ELO = {"k": 48, "k_new": 48, "best": 6, "pull": 0}


def chance(strength1: float, strength2: float) -> float:
    """The chance that team 1 wins. 100 points stronger = 64%, 200 points stronger = 76%."""
    return 1 / (1 + 10 ** ((strength2 - strength1) / 400))


class PlayerRatings:
    """The rating of every player at one moment in time. `learn` moves the ratings after every map."""

    def __init__(self, k: float = K, k_new: float = K_NEW, best: int = BEST, pull: float = PULL) -> None:
        self.k, self.k_new, self.best, self.pull = k, k_new, best, pull
        # Steam account id -> rating. A player we have never seen before starts at 1500
        self.rating: dict = defaultdict(lambda: START_RATING)
        # Steam account id -> how many maps this player has played, to know who is new
        self.maps: dict = defaultdict(int)
        # team name -> the players of its last known map
        self.last_lineup: dict[str, list] = {}

    def lineup(self, team: str) -> list:
        """The last known players of a team. If we never saw any, the team name gets a rating of its own."""
        return self.last_lineup.get(team, [team])

    def strength(self, players: list) -> float:
        """The strength of a team: the average rating of its best players."""
        best = sorted((self.rating[player] for player in players), reverse=True)[: self.best]
        return sum(best) / len(best)

    def learn(self, winners: list, losers: list) -> None:
        """Move the ratings after a map. A surprise moves them a lot, a win of the big favourite hardly at all."""
        # calculate both strengths first: every change below has to start from the ratings before the map
        winner_strength, loser_strength = self.strength(winners), self.strength(losers)
        surprise = 1 - chance(winner_strength, loser_strength)
        for players, strength, sign in ((winners, winner_strength, 1), (losers, loser_strength, -1)):
            for player in players:
                k = self.k_new if self.maps[player] < NEW_MAPS else self.k
                self.rating[player] += sign * k * surprise + self.pull * (strength - self.rating[player])
                self.maps[player] += 1


def load_pro_maps() -> pd.DataFrame:
    """Every pro map: start, end, who won, and per team the name, the players and the heroes.

    The Deadlock API gives the real start and the players. When a map is not in the API, `players1` and `players2`
    are None and we only have the time on Liquipedia. That is often a few hours wrong, and for 1 in 100 maps more than
    two days. Such a map is predicted with what we knew two days before that time, and its result counts from two days
    after it.
    """
    maps = pd.read_csv(PROCESSED / "model_dataset.csv",
                       usecols=["map_uid", "datetime_utc", "team1", "team2", "t1_heroes", "t2_heroes", "team1_win"])
    players = pd.read_csv(PROCESSED / "map_players.csv", usecols=["map_uid", "match_id", "team", "account_id"])
    times = pd.read_csv(API_DIR / "match_players.csv", usecols=["match_id", "start_time", "duration_s"])

    # start and end: the real times from the API, or the time on Liquipedia with two days extra on both sides
    times = players[["map_uid", "match_id"]].drop_duplicates().merge(times.drop_duplicates("match_id"), on="match_id")
    maps = maps.merge(times, on="map_uid", how="left")
    listed = pd.to_datetime(maps["datetime_utc"], utc=True)
    start = pd.to_datetime(maps["start_time"], unit="s", utc=True)
    maps["start"] = start.fillna(listed - UNSURE)
    maps["end"] = (start + pd.to_timedelta(maps["duration_s"], unit="s")).fillna(listed + UNSURE)

    # who played, and which heroes were picked. The heroes become ids, because hero_stats.py works with ids
    lineups = players.groupby(["map_uid", "team"])["account_id"].apply(list).to_dict()
    hero_ids = {name: hero_id for hero_id, name in hero_name_lookup().items()}
    for side in (1, 2):
        maps[f"players{side}"] = [lineups.get(key) for key in zip(maps["map_uid"], maps[f"team{side}"])]
        maps[f"heroes{side}"] = [[hero_ids[name] for name in names.split(";") if name in hero_ids]
                                 for names in maps[f"t{side}_heroes"].fillna("")]
    return maps[["map_uid", "start", "end", "team1", "team2", "players1", "players2", "heroes1", "heroes2", "team1_win"]]


def replay(games: pd.DataFrame, file_age: pd.Timedelta = FILE_AGE, **rules: float) -> tuple[pd.DataFrame, PlayerRatings]:
    """Play all games again in the order in which they really happened. `rules` go to PlayerRatings, to try other settings.

    Returns two things: a table with the strength of both teams for every game, and the ratings after the last game.
        strength1, strength2    at the start of the game, with the players who really play
        site1, site2            what our site can know: with a file of `file_age` old, and the last known players
    With an extra column `times` in `games`, a game can count more than once, or not at all.
    """
    assert (games["start"] < games["end"]).all(), "a game without a length would know its own result"

    # Every game is on the timeline three times. So a game that is still being played when another one starts can't
    # help to predict that other game. When one game ends at the moment another one starts, we learn first.
    LEARN, SITE, PREDICT = 0, 1, 2
    timeline = []
    for game in games.itertuples():
        timeline.append((game.start - file_age, SITE, game))  # write down what our site knows
        timeline.append((game.start, PREDICT, game))  # write down the strengths
        timeline.append((game.end, LEARN, game))  # learn the result
    timeline.sort(key=lambda event: event[:2])

    ratings = PlayerRatings(**rules)
    strengths, site = {}, {}
    for _, what, game in timeline:
        last1, last2 = ratings.lineup(game.team1), ratings.lineup(game.team2)
        if what == SITE:
            site[game.map_uid] = ratings.strength(last1), ratings.strength(last2)
            continue
        # the players who really play if the API knows them, otherwise the last known players of the team
        players1, players2 = game.players1 or last1, game.players2 or last2
        if what == PREDICT:
            strengths[game.map_uid] = ratings.strength(players1), ratings.strength(players2)
            continue

        # the game is over: move the ratings and remember who played for these teams
        winners, losers = (players1, players2) if game.team1_win else (players2, players1)
        for _ in range(getattr(game, "times", 1)):
            ratings.learn(winners, losers)
        if isinstance(game.team1, str):  # private games have no team names
            ratings.last_lineup[game.team1], ratings.last_lineup[game.team2] = players1, players2
    table = pd.DataFrame.from_dict(strengths, orient="index", columns=["strength1", "strength2"])
    table = table.join(pd.DataFrame.from_dict(site, orient="index", columns=["site1", "site2"]))
    return table.rename_axis("map_uid"), ratings
