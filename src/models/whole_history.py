"""Whole-History Rating: how strong was every player in every week, given ALL results so far?

Elo only looks forward. When a team turns out to be very strong, the players who beat it a month earlier get nothing
extra for that. This model solves one big puzzle again before every map: which strengths, for all players and all
weeks at the same time, explain all results until now the best? So it also learns about the past from what came later.
The rating with an uncertainty that we tried before (Glicko) doesn't do that: it only looks forward too.

The puzzle has two parts that pull at the strengths:

    the results       chance to win = the logistic function of (strength of team 1 - strength of team 2),
                      and the strength of a team is the average of its six players
    common sense      new players are around the average (PRIOR_SD), a player changes slowly from week to week (DRIFT),
                      and players who play together are about as good as each other (MATES_SD)

The best answer (the "maximum a posteriori") is unique, and Newton's method finds it in a few steps.

The first two parts of common sense are from the paper. (It keeps new players near the average with a made-up win and
loss, we use a normal distribution.) The third one is ours, because the paper is about Go, a game without teams. It does
the work of two rules in our Elo: "only the best three count" and "everyone moves 5% towards the team". A new player in
a strong team drags it down much less, because that player starts at about 70% of the level of the others. We could not
copy the best three: which three are the best then keeps changing during Newton's method, and it never stops.

Two thirds of the maps have no known players. They get the known line-up of the team that is closest in time, also when
that one came later, or one stand-in for the whole team when we never saw a line-up. The draft points of iteration 5 are
added at the end, just like in the formula.

The paper also has an uncertainty for every rating, and the usual next step is to move an unsure chance towards 50%. We
tried that and left it out: the chances became too careful. When we know little, the most likely strengths are already
close to the average.

No looking into the future: before every map the puzzle is solved with only the maps that had ENDED when it started.
Nothing is learned from `train`: like the Elo, this model uses the results of all pro maps until that moment.

Source: Remi Coulom, "Whole-History Rating: A Bayesian Rating System for Players of Time-Varying Strength", Computers
and Games 2008, https://www.remi-coulom.fr/WHR/WHR.pdf. The paper updates one player at a time, for a Go server with
millions of games. We have a few thousand maps, so we can solve for everybody at once.

Run from the project folder:  uv run python src/models/whole_history.py

Made with the help of Claude Opus 5.6 (Anthropic, 2026).
"""

from __future__ import annotations

import sys
from functools import cache
from pathlib import Path
from typing import NamedTuple

import numpy as np
import pandas as pd
from scipy import sparse
from scipy.sparse.linalg import splu
from scipy.special import expit

sys.path.append(str(Path(__file__).parents[1]))  # the folder src, so that this file also runs on its own
from models.common import LOG_ODDS_PER_POINT, load_features, show
from player_ratings import load_pro_maps

# In rating points, like our Elo. We chose these three on the backtest. Half or double the drift is about as good, so we
# took the middle. A prior of 600 or 2000 was worse on all pro maps.
PRIOR_SD = 1000  # how far new players are from the average. For the average of six new players: 1000 / sqrt(6) = 408
DRIFT = 800  # how much a player changes: the variance per day. In a month that is about sqrt(30 * 800) = 155 points
MATES_SD = 600  # how far players are from the average of their team. Every map together makes them more alike

TEAM_SIZE = 6
DAYS = 7  # one strength per player per WEEK. Per day, as in the paper, gave the same scores and took longer
CLOSE_ENOUGH = 0.01  # stop when no strength moves more than this (2 rating points): the next step would be far smaller
MANY = 100_000  # more than the number of maps and weeks, to put two whole numbers together in one


class Settings(NamedTuple):
    """The three numbers of "common sense", to try other ones."""

    prior_sd: float = PRIOR_SD
    drift: float = DRIFT
    mates_sd: float = MATES_SD


class History(NamedTuple):
    """All pro maps in the order in which they ended, as arrays with a row per map and a column per team."""

    maps: pd.DataFrame
    week: np.ndarray
    team: np.ndarray  # a number for every team name
    players: np.ndarray  # six numbers per team, all -1 when we don't know who played
    known: np.ndarray


@cache
def load_history() -> History:
    maps = load_pro_maps().sort_values(["end", "map_uid"], ignore_index=True)
    names = pd.concat([maps["team1"], maps["team2"], maps["players1"].explode(), maps["players2"].explode()])
    number = {name: i for i, name in enumerate(names.dropna().unique())}

    nobody = [-1] * TEAM_SIZE
    team = np.array([[number[name] for name in pair] for pair in zip(maps["team1"], maps["team2"])])
    players = np.array([[[number[player] for player in lineup] if lineup else nobody for lineup in pair]
                        for pair in zip(maps["players1"], maps["players2"])])
    week = (maps["start"] - pd.Timestamp("2024-01-01", tz="UTC")).dt.days.to_numpy() // DAYS
    return History(maps, week, team, players, players[:, :, 0] >= 0)


def lineups(history: History, rows: np.ndarray, ended: int, only_names: bool = False) -> np.ndarray:
    """Who played in these maps, as far as we can know when the first `ended` maps have ended. Shape: maps, 2, 6.

    Unknown line-up? Then the known one of that team that is closest in time, before or after. A team without any known
    line-up is one stand-in: the number of the team name, and five times -1. With `only_names` we only know the names of
    the teams for the maps that have not ended, like our site.
    """
    where, side = np.nonzero(history.known[:ended])
    keys = history.team[where, side] * MANY + where  # sorted by team, and then by time
    order = np.argsort(keys)
    keys, where, side = keys[order], where[order], side[order]

    team, week = history.team[rows], history.week[rows][:, None]
    after = np.searchsorted(keys, team * MANY + rows[:, None])
    distance = []
    for spot in (after - 1, after):
        inside = spot.clip(0, len(keys) - 1)
        same_team = (spot == inside) & (keys[inside] // MANY == team)
        distance.append(np.where(same_team, np.abs(history.week[where[inside]] - week), MANY))
    closest = np.where(distance[1] < distance[0], after, after - 1).clip(0, len(keys) - 1)

    stand_in = np.full((*team.shape, TEAM_SIZE), -1)
    stand_in[:, :, 0] = team
    found = np.where(np.minimum(*distance)[:, :, None] < MANY, history.players[where[closest], side[closest]], stand_in)
    known = history.known[rows] & ((rows < ended) | (not only_names))[:, None]
    return np.where(known[:, :, None], history.players[rows], found)


def common_sense(keys: np.ndarray, together: sparse.csr_matrix, settings: Settings) -> sparse.csc_matrix:
    """What we believe about the strengths before we see a result, as a matrix P: the penalty is x @ P @ x / 2.

    `keys` has the player and the week of every strength, sorted. `together` has a row per team per map with a 1 for
    every strength that plays in it.
    """
    points = LOG_ODDS_PER_POINT
    size = together.sum(axis=1).A1
    # A stand-in is the average of six players that we don't know, so it is six times as certain as one player.
    sure = np.ones(len(keys))
    sure[together[size == 1].indices] = TEAM_SIZE

    player, week = np.divmod(keys, MANY)
    first = np.diff(player, prepend=-1) != 0
    weeks = np.diff(week, prepend=0)
    new = np.where(first, sure / (settings.prior_sd * points) ** 2, 0)
    step = np.where(first, 0, sure / (settings.drift * points**2 * DAYS * np.where(first, 1, weeks)))
    after_me = np.append(step[1:], 0)
    alone = sparse.diags([new + step + after_me, -step[1:], -step[1:]], [0, 1, -1])

    # The squared distance to the average of the team, added up over all teams and maps.
    mates = sparse.diags(together.sum(axis=0).A1) - together.T @ sparse.diags(1 / size) @ together
    return (alone + mates / (settings.mates_sd * points) ** 2).tocsc()


def most_likely(prior: sparse.csc_matrix, seen: sparse.csr_matrix, won: np.ndarray, x: np.ndarray) -> np.ndarray:
    """The strengths that fit the results and common sense best: Newton's method, starting from `x`."""

    def penalty(x: np.ndarray) -> float:
        return np.logaddexp(0, (1 - 2 * won) * (seen @ x)).sum() + x @ (prior @ x) / 2

    while True:
        chance = expit(seen @ x)
        slope = seen.T @ (won - chance) - prior @ x
        curve = prior + seen.T @ sparse.diags(chance * (1 - chance)) @ seen
        step = splu(curve.tocsc(), permc_spec="MMD_AT_PLUS_A", diag_pivot_thresh=0,
                    options={"SymmetricMode": True}).solve(slope)
        if np.abs(step).max() < CLOSE_ENOUGH:
            return x + step
        while penalty(x + step) > penalty(x):  # a step that is too big makes it worse: take half of it
            step /= 2
        x = x + step


def team_strengths(map_uids: pd.Series, file_age: pd.Timedelta | None = None, settings: Settings = Settings()) -> pd.DataFrame:
    """The strength of team 1 and team 2 for every map, in log-odds. Solves the puzzle again for every start time.

    With a `file_age` it is what our site can know: a file that was made that long before the start, and only the names of
    the teams.
    """
    history = load_history()
    won = history.maps["team1_win"].to_numpy()
    keys, x = np.array([-1]), np.zeros(1)
    strengths = []
    for start, asked in history.maps[history.maps["map_uid"].isin(map_uids)].groupby("start"):
        ended = history.maps["end"].searchsorted(start - (file_age or pd.Timedelta(0)), side="right")
        rows = np.concatenate([np.arange(ended), asked.index])
        # Two rows per map, one per team. The maps we ask about are in it too, but without a result.
        members = lineups(history, rows, ended, only_names=file_age is not None).reshape(-1, TEAM_SIZE)
        row, place = np.nonzero(members >= 0)
        old_keys, old_x = keys, x
        keys, column = np.unique(members[row, place] * MANY + history.week[rows][row // 2], return_inverse=True)
        together = sparse.csr_matrix((np.ones(len(row)), (row, column)), shape=(len(members), len(keys)))
        team_strength = sparse.diags(1 / together.sum(axis=1).A1) @ together
        difference = team_strength[0::2] - team_strength[1::2]

        # Start from the last answer: then a few steps are enough. Somebody new starts at 0, the average.
        latest = np.searchsorted(old_keys, keys, side="right") - 1
        x = np.where(old_keys[latest] // MANY == keys // MANY, old_x[latest], 0)
        x = most_likely(common_sense(keys, together, settings), difference[:ended], won[:ended], x)
        strengths.append(pd.DataFrame((team_strength[2 * ended:] @ x).reshape(-1, 2), index=asked["map_uid"],
                                      columns=["strength1", "strength2"]))
    return pd.concat(strengths)


def predict(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None, **settings: float) -> np.ndarray:
    """The chance that team 1 wins. `train` isn't used, see above. `settings` go to `Settings`, to try other ones."""
    strength = team_strengths(test["map_uid"], file_age, Settings(**settings)).loc[test["map_uid"]]
    draft = LOG_ODDS_PER_POINT * load_features().loc[test["map_uid"], "draft"]
    return expit(strength["strength1"] - strength["strength2"] + draft).clip(0.001, 0.999).to_numpy()


if __name__ == "__main__":
    show("whole_history", predict)
