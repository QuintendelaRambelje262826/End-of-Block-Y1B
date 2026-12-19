"""Pre-match features without data leakage.

`MatchHistory` replays every pro map in time order. For each map it first asks
`features(...)` (which only looks at maps that were played *earlier*) and only then
calls `update(...)` with the result. The same object can afterwards produce
features for a match that hasn't happened yet, which is what the predictor does.

Features (each for team 1 and team 2, plus `diff_` = team 1 minus team 2):
    elo                 Elo rating from all earlier pro maps (start 1500)
    maps_played         number of earlier pro maps
    form                win rate over the last `form_window` maps (smoothed towards 50%)
    hero_meta_wr        mean recent pro win rate of the 6 picked heroes (last `hero_window_days`)
    team_hero_games     mean number of earlier maps the team played each picked hero
    team_hero_wr        the team's own win rate on its picked heroes (smoothed)
    player_kda / player_nw_min / player_dmg_min / player_wr
                        mean recent form of the 6 players (Deadlock API stats)
    players_known       how many of the 6 players have earlier API stats
Plus: elo_win_prob (Elo's own estimate), h2h_maps, h2h_t1_wr.
"""

from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timedelta

ELO_START = 1500.0


def smoothed_rate(wins: float, games: float, prior_games: float) -> float:
    """Win rate pulled towards 50% when there are few games (a simple Bayesian average)."""
    return (wins + 0.5 * prior_games) / (games + prior_games)


@dataclass
class PlayerGame:
    won: int
    kda: float
    nw_per_min: float
    dmg_per_min: float


@dataclass
class TeamSide:
    """Everything we know about one side of a map before it starts."""

    team: str
    heroes: list[str]  # may be empty when the draft is unknown
    players: list[int]  # Steam account ids; may be empty


class RollingWindow:
    """Wins/games of events inside a sliding time window (times must not go backwards)."""

    def __init__(self, days: int):
        self.span = timedelta(days=days)
        self.events: deque[tuple[datetime, int]] = deque()
        self.wins = 0

    def _expire(self, now: datetime) -> None:
        while self.events and self.events[0][0] < now - self.span:
            self.wins -= self.events.popleft()[1]

    def add(self, when: datetime, won: int) -> None:
        self.events.append((when, won))
        self.wins += won

    def stats(self, now: datetime) -> tuple[int, int]:
        self._expire(now)
        return self.wins, len(self.events)


class MatchHistory:
    def __init__(self, k_factor: float = 32, form_window: int = 10, hero_window_days: int = 120,
                 player_window: int = 15, prior_games: float = 10):
        self.k_factor = k_factor
        self.form_window = form_window
        self.prior_games = prior_games
        self.elo: dict[str, float] = defaultdict(lambda: ELO_START)
        self.team_results: dict[str, list[int]] = defaultdict(list)
        self.head_to_head: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0])  # [wins of first, games]
        self.hero_window: dict[str, RollingWindow] = defaultdict(lambda: RollingWindow(hero_window_days))
        self.team_hero: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0])  # [wins, games]
        self.player_games: dict[int, deque[PlayerGame]] = defaultdict(lambda: deque(maxlen=player_window))
        self.last_lineup: dict[str, list[int]] = {}
        self.last_played: dict[str, datetime] = {}

    # ------------------------------------------------------------------ features
    def _side_features(self, side: TeamSide, when: datetime) -> dict[str, float]:
        results = self.team_results[side.team]
        recent = results[-self.form_window :]
        f = {
            "elo": self.elo[side.team],
            "maps_played": len(results),
            "form": smoothed_rate(sum(recent), len(recent), prior_games=4),
        }

        if side.heroes:
            meta = [smoothed_rate(*self.hero_window[h].stats(when), self.prior_games) for h in side.heroes]
            comfort = [self.team_hero[(side.team, h)] for h in side.heroes]
            f["hero_meta_wr"] = sum(meta) / len(meta)
            f["team_hero_games"] = sum(g for _, g in comfort) / len(comfort)
            f["team_hero_wr"] = smoothed_rate(sum(w for w, _ in comfort), sum(g for _, g in comfort), self.prior_games)
        else:
            f["hero_meta_wr"] = f["team_hero_games"] = f["team_hero_wr"] = float("nan")

        players = side.players or self.last_lineup.get(side.team, [])
        games = [list(self.player_games[p]) for p in players if self.player_games[p]]
        f["players_known"] = len(games)
        for name in ("kda", "nw_per_min", "dmg_per_min", "wr"):
            if games:
                attr = "won" if name == "wr" else name
                per_player = [sum(getattr(g, attr) for g in gs) / len(gs) for gs in games]
                f[f"player_{name}"] = sum(per_player) / len(per_player)
            else:
                f[f"player_{name}"] = float("nan")
        return f

    def features(self, side1: TeamSide, side2: TeamSide, when: datetime) -> dict[str, float]:
        f1 = self._side_features(side1, when)
        f2 = self._side_features(side2, when)
        row = {f"t1_{k}": v for k, v in f1.items()} | {f"t2_{k}": v for k, v in f2.items()}
        row |= {f"diff_{k}": f1[k] - f2[k] for k in f1}
        row["elo_win_prob"] = 1 / (1 + 10 ** ((f2["elo"] - f1["elo"]) / 400))
        key, flip = self._h2h_key(side1.team, side2.team)
        wins_first, games = self.head_to_head[key]
        wins_t1 = games - wins_first if flip else wins_first
        row["h2h_maps"] = games
        row["h2h_t1_wr"] = smoothed_rate(wins_t1, games, prior_games=2)
        return row

    # ------------------------------------------------------------------ updates
    @staticmethod
    def _h2h_key(a: str, b: str) -> tuple[tuple[str, str], bool]:
        return ((a, b), False) if a <= b else ((b, a), True)

    def update(self, side1: TeamSide, side2: TeamSide, when: datetime, team1_won: int,
               player_stats: dict[int, PlayerGame] | None = None) -> None:
        # Elo: the winner takes points from the loser, more for an upset.
        expected = 1 / (1 + 10 ** ((self.elo[side2.team] - self.elo[side1.team]) / 400))
        change = self.k_factor * (team1_won - expected)
        self.elo[side1.team] += change
        self.elo[side2.team] -= change

        for side, won in ((side1, team1_won), (side2, 1 - team1_won)):
            self.team_results[side.team].append(won)
            self.last_played[side.team] = when
            for hero in side.heroes:
                self.hero_window[hero].add(when, won)
                stats = self.team_hero[(side.team, hero)]
                stats[0] += won
                stats[1] += 1
            if side.players:
                self.last_lineup[side.team] = list(side.players)

        key, flip = self._h2h_key(side1.team, side2.team)
        self.head_to_head[key][0] += (1 - team1_won) if flip else team1_won
        self.head_to_head[key][1] += 1

        for account_id, game in (player_stats or {}).items():
            self.player_games[account_id].append(game)
