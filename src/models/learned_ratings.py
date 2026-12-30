"""A rating system that is learned: a small network decides how the rating of a player moves after a map.

All our ratings so far follow rules that people made up. In player_ratings.py a new player moves 4 times as fast,
because we tried that and it worked. Here a network looks at what happened on a map and corrects those rules itself:

    after a map     the network sees 15 numbers per player: who won, how big the surprise was, how long the map took, how
                    much the player had played, and how the player did compared to the other eleven (souls, kills, deaths,
                    assists, damage). It answers with three corrections: how much faster or slower the rating moves, how
                    hard the player is pulled to the level of the team, and points that are added or taken away.
    before a map    the strength of a team is the average of its best three players plus the draft, as in our final model.
                    Here too the network may change a few things: how much the best player counts against the second best,
                    how much experience and the draft count, and how sure we are when we had to guess the line-up.

It is one layer: every correction is a sum of the 15 numbers times a weight. With all weights at 0 it is our final model,
so it starts from something that works and only has to learn what is missing. (One small difference: when a guessed line-up
has the same player on both sides, that player's two changes are added up here, and done one after the other there.)

How it learns: we play all maps again from the first to the last, look at how good every prediction was, and work out for
every weight how the predictions would have been better. That goes back through the whole season: a weight that moves a
rating in January changes the predictions of all later maps of that player.

How it differs from what we tried before: notebook 6 gave the finished ratings to a model as columns, and the ratings
stayed as they were. Here the model changes the ratings themselves.

What we left out: a hidden layer, and three extra numbers per player that the network could use as it liked. Both were in
the first plan. They did not make the predictions better, and this is much easier to understand.

No looking into the future: a map is predicted at its start and changes the ratings when it has ended. The weights come
from the maps in `train` only. While we predict `test` they stay the same, but the ratings go on moving, like the Elo does.
Two thirds of the maps have no statistics. Then those inputs are 0, and an extra input tells the network that they are
missing.

Sources:
    A memory per person that a network changes after every event, used to predict the next event:
        Rossi and others (2020), Temporal Graph Networks for Deep Learning on Dynamic Graphs,
        https://arxiv.org/abs/2006.10637
    Learning from a whole history of right and wrong answers what somebody can do now:
        Piech and others (2015), Deep Knowledge Tracing, https://arxiv.org/abs/1506.05908
    Computing events without people in common side by side (`side_by_side`, there it is called t-Batch):
        Kumar, Zhang and Leskovec (2019), Predicting Dynamic Embedding Trajectory in Temporal Interaction Networks,
        https://arxiv.org/abs/1908.01207
    The way the weights are changed (`learn_weights`): Kingma and Ba (2014), Adam: A Method for Stochastic Optimization,
        https://arxiv.org/abs/1412.6980

Needs jax. Run from the project folder:  uv run --group experiments python src/models/learned_ratings.py

Made with the help of Claude Opus 5.6 (Anthropic, 2026).
"""

from __future__ import annotations

import sys
from collections import defaultdict
from functools import cache, partial
from pathlib import Path

try:
    import jax
except ModuleNotFoundError as error:
    raise ModuleNotFoundError("This model needs jax. Run it with: uv run --group experiments python ...") from error
import jax.numpy as jnp
import numpy as np
import pandas as pd
from jax.flatten_util import ravel_pytree

sys.path.append(str(Path(__file__).parents[1]))  # the folder src, so that this file also runs on its own
import player_ratings
from models.common import LOG_ODDS_PER_POINT, finished, load_features, show, timeline
from player_ratings import BEST, K, K_NEW, NEW_MAPS, PULL, load_pro_maps

jax.config.update("jax_enable_x64", True)  # with 16 digits instead of 7, rounding can't change what it learns

STATS = ["net_worth", "kills", "deaths", "assists", "player_damage"]
INPUTS = ["won", "surprise", "new", "experience", "below_team", "line_up_known", "length", "length_if_won",
          "level_of_both", "souls_of_team", *STATS]
OUTPUTS = ["speed", "pull", "extra"]
EXTRA_POINTS = 16  # how many rating points one unit of "extra" is: half of the normal K

TEAM_SIZE = 6
USUAL_LENGTH = 1800  # seconds, the average length of a pro map
LEARN_FROM = pd.Timestamp("2024-10-01", tz="UTC")  # the first month with players in the data

STAY_CLOSE = 100  # how strongly the weights are pulled back to 0, our own rules. With 30 it learns luck
STEPS = 50  # with 200 steps the chances change by only 0.2 percentage points on average
STEP_SIZE = 0.02
WIDTH = 8  # how many maps are computed side by side. Only changes how long it takes

Weights = dict[str, jax.Array]
Events = dict[str, np.ndarray]


@cache
def load_maps() -> pd.DataFrame:
    """Every pro map with the points of the draft, how long it took, and how every player did."""
    maps = load_pro_maps().set_index("map_uid", drop=False)
    maps["draft"] = load_features()["draft"].reindex(maps.index)
    players = pd.read_csv(player_ratings.PROCESSED / "map_players.csv")
    maps["duration_s"] = players.groupby("map_uid")["duration_s"].first().reindex(maps.index)

    # compared to all twelve players on the map: 0 is average, 1 is one standard deviation more
    per_map = players.groupby("map_uid")[STATS]
    compared = (players[STATS] - per_map.transform("mean")) / per_map.transform("std").clip(lower=1e-6)
    lines: dict[str, dict] = defaultdict(dict)
    for map_uid, player, line in zip(players["map_uid"], players["account_id"], compared.to_numpy()):
        lines[map_uid][player] = line
    maps["stats"] = [lines.get(map_uid, {}) for map_uid in maps.index]
    return maps


def make_timeline(maps: pd.DataFrame, file_age: pd.Timedelta | None = None) -> tuple[Events, pd.DataFrame]:
    """Every map twice, at its start (to predict) and at its end (to learn), in the order in which it really happened.
    With a `file_age` we predict like our site: that long before the start, and only with the names of the teams.

    Returns the numbers per event, and a table that says for every
    event which map it is and if it is a prediction. When we learn, the winner is always the first of the two teams.
    """
    in_order = timeline(maps, file_age or pd.Timedelta(0))
    per_player, per_map = (len(in_order), 2, TEAM_SIZE), (len(in_order), 1, 1)
    events = {"who": np.zeros(per_player, int), "stats": np.zeros((*per_player, len(STATS)))}
    events |= {name: np.zeros(per_player) for name in ("here", "played")}
    events |= {name: np.zeros(per_map) for name in ("learn", "known", "length", "draft", "team1_win")}
    number: dict = defaultdict(lambda: len(number))
    played: dict = defaultdict(int)
    last_lineup: dict[str, list] = {}

    for i, (_, learn, game) in enumerate(in_order):
        known = bool(game.players1) and (learn or file_age is None)
        teams = [game.players1 if known else last_lineup.get(game.team1, [game.team1]),
                 game.players2 if known else last_lineup.get(game.team2, [game.team2])]
        events["learn"][i], events["known"][i] = learn, known
        events["draft"][i], events["team1_win"][i] = game.draft * LOG_ODDS_PER_POINT, game.team1_win
        if learn:
            last_lineup[game.team1], last_lineup[game.team2] = teams
            if not game.team1_win:
                teams.reverse()
            if game.players1:
                events["length"][i] = 3 * np.log(game.duration_s / USUAL_LENGTH)
        for side, players in enumerate(teams):
            for place, player in enumerate(players):
                events["who"][i, side, place], events["here"][i, side, place] = number[player], 1
                events["played"][i, side, place] = played[player]
                if learn:
                    played[player] += 1
                    events["stats"][i, side, place] = game.stats.get(player, 0)
    table = pd.DataFrame([(game.map_uid, game.start, not learn) for _, learn, game in in_order],
                         columns=["map_uid", "start", "predict"])
    return events, table


def side_by_side(events: Events) -> tuple[Events, tuple[np.ndarray, np.ndarray]]:
    """Put events that don't touch the same players in one batch. The answers stay the same, but it is faster.

    An event goes in the first batch where all its players have their newest rating. Within a batch every rating is read
    before one is changed. Also returns the place of every event: its batch, and its position in that batch.
    """
    ready, last_read, filled = defaultdict(int), defaultdict(int), defaultdict(int)
    batches, positions = [], []
    for who, here, learn in zip(events["who"], events["here"], events["learn"].ravel()):
        players = who[here > 0].tolist()
        batch = max(ready[player] for player in players)
        if learn:
            batch = max(batch, *(last_read[player] for player in players))
        while filled[batch] == WIDTH:
            batch += 1
        batches.append(batch)
        positions.append(filled[batch])
        filled[batch] += 1
        for player in players:
            if learn:
                ready[player] = batch + 1
            else:
                last_read[player] = max(last_read[player], batch)

    place = np.array(batches), np.array(positions)
    batched = {}
    for name, values in events.items():
        # an empty place in a batch holds teams of six players that never learn, so that no team is divided by 0
        batched[name] = np.full((max(batches) + 1, WIDTH, *values.shape[1:]), name == "here", values.dtype)
        batched[name][place] = values
    return batched, place


def elo_rules() -> Weights:
    """All corrections at 0. Then the network is exactly our final model."""
    return {
        "update": jnp.zeros((len(INPUTS), len(OUTPUTS))), "update_always": jnp.zeros(len(OUTPUTS)),
        "best_first": jnp.zeros(TEAM_SIZE), "experience": jnp.zeros(()), "draft": jnp.zeros(()),
        "sure": jnp.zeros(()), "sure_if_guessed": jnp.zeros(()),
    }


def average_of_best(rating: jax.Array, here: jax.Array, correction: jax.Array, value: jax.Array) -> jax.Array:
    """The average `value` per team, where the best three players count. `correction` changes how much each one counts."""
    rating = jnp.where(here > 0, rating, -jnp.inf)
    mine, other = rating[..., :, None], rating[..., None, :]
    earlier = jnp.tril(jnp.ones((TEAM_SIZE, TEAM_SIZE), bool), -1)  # with the same rating, the first one goes first
    place = ((other > mine) | ((other == mine) & earlier)).sum(-1)
    counts = (jnp.where(jnp.arange(TEAM_SIZE) < BEST, 1 / BEST, 0) + correction)[place] * here
    return (counts * value).sum(-1, keepdims=True) / counts.sum(-1, keepdims=True)


def predict_maps(weights: Weights, rating: jax.Array, maps: Events) -> jax.Array:
    """The log-odds that the first team wins. Changing the teams around only changes the sign."""
    value = rating + weights["experience"] * jnp.log1p(maps["played"]) / 3
    strength = average_of_best(rating, maps["here"], weights["best_first"], value)
    difference = strength[:, :1] - strength[:, 1:] + (1 + weights["draft"]) * maps["draft"]
    return difference * jnp.exp(weights["sure"] + weights["sure_if_guessed"] * (1 - maps["known"]))


def rating_changes(weights: Weights, rating: jax.Array, maps: Events) -> jax.Array:
    """How the rating of every player moves after a map: the rules of player_ratings.py with the network's corrections."""
    strength = average_of_best(rating, maps["here"], jnp.zeros(TEAM_SIZE), rating)
    surprise = 1 - jax.nn.sigmoid(strength[:, :1] - strength[:, 1:])
    won = jnp.array([1.0, -1.0])[:, None]
    new = maps["played"] < NEW_MAPS

    # in the order of INPUTS. Most are between -1 and 1, the level of both teams goes up to 2.5
    seen = [won, 2 * surprise - 1, new, jnp.log1p(maps["played"]) / 3 - 1, strength - rating, maps["known"],
            maps["length"], maps["length"] * won, strength.mean(1, keepdims=True),
            maps["stats"][..., 0].mean(-1, keepdims=True)]
    seen = jnp.stack([jnp.broadcast_to(value, rating.shape) for value in seen], -1)
    answer = jnp.concatenate([seen, maps["stats"]], -1) @ weights["update"] + weights["update_always"]
    speed, pull = (jnp.exp(2 * jnp.tanh(answer[..., i] / 2)) for i in (0, 1))  # 1 is our own rule, 7 the most

    k = jnp.where(new, K_NEW, K) * LOG_ODDS_PER_POINT
    extra = EXTRA_POINTS * LOG_ODDS_PER_POINT * answer[..., 2]
    return won * k * surprise * speed + PULL * pull * (strength - rating) + extra


def replay(weights: Weights, events: Events, players: int) -> jax.Array:
    """Play all batches in order and return the log-odds of every event. Ratings are in log-odds, 0 is the start rating."""
    def one_batch(ratings: jax.Array, maps: Events) -> tuple[jax.Array, jax.Array]:
        rating = ratings[maps["who"]]
        changes = rating_changes(weights, rating, maps) * maps["here"] * maps["learn"]
        return ratings.at[maps["who"]].add(changes), predict_maps(weights, rating, maps)

    return jax.lax.scan(one_batch, jnp.zeros(players), events)[1]


@partial(jax.jit, static_argnames="players")
def learn_weights(events: Events, scored: jax.Array, players: int, stay_close: float) -> Weights:
    """Find the weights that predict the `scored` maps best and stay close to our own rules, with Adam."""
    start, as_weights = ravel_pytree(elo_rules())

    def loss(numbers: jax.Array) -> jax.Array:
        log_odds = replay(as_weights(numbers), events, players)
        wrong = jax.nn.softplus(jnp.where(events["team1_win"] > 0, -log_odds, log_odds))  # the log loss of every map
        return ((wrong * scored).sum() + stay_close * (numbers ** 2).sum()) / scored.sum()

    def one_step(state: tuple, step: jax.Array) -> tuple[tuple, None]:
        numbers, average, square = state
        slope = jax.grad(loss)(numbers)
        average, square = 0.9 * average + 0.1 * slope, 0.999 * square + 0.001 * slope ** 2
        direction = average / (1 - 0.9 ** step) / (jnp.sqrt(square / (1 - 0.999 ** step)) + 1e-8)
        return (numbers - STEP_SIZE * direction, average, square), None

    state = (start, jnp.zeros_like(start), jnp.zeros_like(start))
    return as_weights(jax.lax.scan(one_step, state, jnp.arange(1, STEPS + 1))[0][0])


def fit(maps: pd.DataFrame, file_age: pd.Timedelta | None = None, stay_close: float = STAY_CLOSE) -> Weights:
    """Learn the weights from these maps."""
    events, table = make_timeline(maps, file_age)
    batched, place = side_by_side(events)
    scored = np.zeros_like(batched["learn"])
    scored[place] = (table["predict"] & (table["start"] >= LEARN_FROM)).to_numpy()[:, None, None]
    return learn_weights(batched, scored, events["who"].max() + 1, stay_close)


def chances(weights: Weights, maps: pd.DataFrame, file_age: pd.Timedelta | None = None) -> pd.Series:
    """The chance that team 1 wins for all these maps, each one with only the maps that ended before it."""
    events, table = make_timeline(maps, file_age)
    batched, place = side_by_side(events)
    log_odds = np.asarray(jax.jit(replay, static_argnames="players")(weights, batched, events["who"].max() + 1))[place]
    chance = pd.Series(1 / (1 + np.exp(-log_odds.ravel().astype(float))), index=table["map_uid"])
    return chance[table["predict"].to_numpy()]


def predict(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None,
            stay_close: float = STAY_CLOSE) -> np.ndarray:
    """The chance that team 1 wins for every row of `test`."""
    maps = load_maps()
    known = finished(train, test, file_age)["map_uid"]
    weights = fit(maps[maps.index.isin(known)], file_age, stay_close)
    last_start = maps.loc[test["map_uid"], "start"].max()
    return chances(weights, maps[maps["start"] <= last_start], file_age).loc[test["map_uid"]].clip(0.001, 0.999).to_numpy()


if __name__ == "__main__":
    show("learned_ratings", predict)
