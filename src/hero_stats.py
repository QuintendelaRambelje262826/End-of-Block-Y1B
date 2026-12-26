"""How strong is every hero right now? In rating points, from the public games of good players.

A hero that wins more in public games of Phantom rank and higher also wins a bit more in pro games. For every 1% that
its win rate is above the average hero, a hero is worth 2.5 rating points. If public games and pro games were the
same, 1% would be worth 7 points. Iteration 5 shows where the 2.5 comes from.

The win rate is taken over the last two weeks, always from days BEFORE the day of the map. For the file of our site the
newest day can be half a day: the games until the download.

Output: data/raw/deadlock_api/hero_days.csv    (one row per hero per day: wins and games)

Run from the project folder:  uv run python src/hero_stats.py
"""

from __future__ import annotations

import pandas as pd

from deadlock_api import API_DIR, API_HOST
from http_client import PoliteClient

HERO_DAYS_FILE = API_DIR / "hero_days.csv"
FIRST_DAY = "2024-11-01"  # the first games with a rank in the API are from 22 November 2024
PHANTOM = 91  # rank 9, level 1. Higher ranks have too few games right after a rank reset
WINDOW_DAYS = 14
PRIOR_GAMES = 200  # extra average games for every hero, so a hero with few games stays close to 0 points
POINTS_PER_PERCENT = 2.5


def download() -> pd.DataFrame:
    """Ask the API for the wins and games of every hero per day, one month at a time."""
    client = PoliteClient(API_HOST, min_interval_s=1, timeout_s=120)
    rows = []
    for month in pd.period_range(FIRST_DAY, pd.Timestamp.now(), freq="M"):
        start = month.start_time.tz_localize("UTC")
        end = (month + 1).start_time.tz_localize("UTC")
        rows += client.get_json("/v1/analytics/hero-stats", {
            "bucket": "start_time_day",
            "min_average_badge": PHANTOM,
            "min_unix_timestamp": int(start.timestamp()),
            "max_unix_timestamp": int(end.timestamp()) - 1,
        })

    days = pd.DataFrame(rows)
    days["day"] = pd.to_datetime(days["bucket"], unit="s").dt.date
    # a game around midnight on the first of the month can come back in two requests: add the parts
    return days.groupby(["day", "hero_id"], as_index=False)[["wins", "matches"]].sum()


def hero_points(days: pd.DataFrame) -> pd.DataFrame:
    """The rating points of every hero (columns: hero ids) for a map on that day (rows). 0 is an average hero."""
    # one row per day, one column per hero. Days without games get a row with zeros, so 14 rows are always 14 days
    table = days.pivot(index="day", columns="hero_id", values=["wins", "matches"])
    every_day = pd.date_range(table.index.min(), table.index.max() + pd.Timedelta(days=1))
    table = table.reindex(every_day).fillna(0)

    # add up the last 14 days. shift(1) moves everything one day down, so a map only uses days before its own day
    last_weeks = table.rolling(WINDOW_DAYS, min_periods=1).sum().shift(1).fillna(0)
    wins, games = last_weeks["wins"], last_weeks["matches"]

    # how far is every hero above or below the average? The extra PRIOR_GAMES pull heroes with few games towards 0
    average = wins.sum(axis=1) / games.sum(axis=1)
    percent_above_average = 100 * (wins - games.mul(average, axis=0)) / (games + PRIOR_GAMES)
    return (POINTS_PER_PERCENT * percent_above_average).fillna(0)


def load_hero_points() -> pd.DataFrame:
    """The points of every hero on every day, from the downloaded file."""
    return hero_points(pd.read_csv(HERO_DAYS_FILE, parse_dates=["day"]))


def draft_points(points: pd.DataFrame, day: pd.Timestamp, hero_ids: list[int]) -> float:
    """The points of a team's picks together. Works for a half finished draft too: an open slot counts as 0."""
    if day not in points.index:  # a map from before we had hero stats
        return 0.0
    today = points.loc[day]
    return float(sum(today.get(hero, 0) for hero in hero_ids))


def main() -> None:
    days = download()
    days.to_csv(HERO_DAYS_FILE, index=False)
    print(f"Saved {len(days)} rows, {days['day'].min()} to {days['day'].max()}")


if __name__ == "__main__":
    main()
