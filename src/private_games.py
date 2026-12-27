"""Only for iterations 3 and 4: the private games of pro players, mostly scrims. The final model does NOT use them.

Pro teams practise against each other in private lobbies, and the Deadlock API knows those games: who played, on
which side, and who won. In iteration 3 we tried to learn from them too.

Input:  data/processed/map_players.csv               (build_dataset.py: the Steam ids of the pro players)
Output: data/raw/deadlock_api/private_games/*.csv    (one file per month, one row per player per game)

The output is NOT in git. Everyone can look these games up in the API, but teams see their scrim results as private.

The first run takes about 15 minutes. After that only the newest months are downloaded.

Run from the project folder:  uv run python src/private_games.py
"""

from __future__ import annotations

import pandas as pd

from deadlock_api import API_DIR, API_HOST
from http_client import PROJECT_DIR, PoliteClient

GAMES_DIR = API_DIR / "private_games"
PRO_PLAYERS_FILE = PROJECT_DIR / "data" / "processed" / "map_players.csv"
FIRST_MONTH = "2024-10"  # the API has no private games of pro players before this
MIN_DURATION_S = 600  # shorter games are mostly restarts
ACCOUNTS_PER_REQUEST = 400  # more would make the url too long
MIN_PRO_PLAYERS = 5


def pro_accounts() -> list[int]:
    """The Steam account ids of everybody who ever played a pro map."""
    players = pd.read_csv(PRO_PLAYERS_FILE, usecols=["account_id"])
    return sorted(players["account_id"].dropna().astype("int64").unique())


def player_rows(game: dict) -> list[dict]:
    """One game from the API as 12 rows: who played, on which side, and did they win?"""
    return [
        {
            "match_id": game["match_id"],
            "start_time": game["start_time"],
            "duration_s": game["duration_s"],
            "account_id": player["account_id"],
            "team": player["team"],
            "won": int(player["team"] == game["winning_team"]),
        }
        for player in game["players"]
    ]


def download_month(client: PoliteClient, month: str, accounts: list[int]) -> pd.DataFrame:
    """All private games of the pro players in one month."""
    start = pd.Timestamp(month, tz="UTC")
    end = start + pd.DateOffset(months=1)
    rows = []
    for i in range(0, len(accounts), ACCOUNTS_PER_REQUEST):
        games = client.get_json("/v1/matches/metadata", {
            "account_ids": ",".join(map(str, accounts[i : i + ACCOUNTS_PER_REQUEST])),
            "match_mode": "private_lobby",
            "game_mode": "normal",  # 6 against 6, not Street Brawl
            "min_duration_s": MIN_DURATION_S,
            "min_unix_timestamp": int(start.timestamp()),
            "max_unix_timestamp": int(end.timestamp()) - 1,
            "include_info": "true",
            "include_player_kda": "true",  # the lightest option that says who played on which side
            "limit": 10000,
        })
        rows += [row for game in games for row in player_rows(game)]
    # a game with players from two requests comes back twice
    return pd.DataFrame(rows).drop_duplicates(["match_id", "account_id"])


def load_private_games() -> pd.DataFrame:
    """The private games between pro players, in the shape that `replay` in player_ratings.py needs.

    A pro is somebody who has played a pro map. On the day of a scrim nobody knows who becomes a pro later, so a game
    only counts from the moment that 5 players of both teams have started a pro map. That moment is then its `end`.
    """
    pros = pd.read_csv(PRO_PLAYERS_FILE, usecols=["match_id", "account_id"])
    times = pd.read_csv(API_DIR / "match_players.csv", usecols=["match_id", "start_time"]).drop_duplicates("match_id")
    first_pro_map = pros.merge(times, on="match_id").groupby("account_id")["start_time"].min()

    files = sorted(GAMES_DIR.glob("*.csv"))
    if not files:
        raise FileNotFoundError("The private games are not in git. First run: uv run python src/private_games.py")
    games = pd.concat(pd.read_csv(file) for file in files)
    games = games[~games["match_id"].isin(pros["match_id"])]  # pro maps are played in private lobbies too
    games = games[games.groupby(["match_id", "team"])["account_id"].transform("size") == 6]
    games["start"] = pd.to_datetime(games["start_time"], utc=True)
    games["end"] = games["start"] + pd.to_timedelta(games["duration_s"], unit="s")
    games["pro_since"] = pd.to_datetime(games["account_id"].map(first_pro_map), unit="s", utc=True)

    teams = games.sort_values("pro_since").groupby(["match_id", "start", "end", "team"]).agg(
        players=("account_id", list), won=("won", "max"),
        known_since=("pro_since", lambda dates: dates.iloc[MIN_PRO_PLAYERS - 1]))
    teams = teams.dropna(subset="known_since")

    amber, sapphire = (teams.xs(side, level="team").reset_index() for side in ("Team0", "Team1"))
    games = amber.merge(sapphire, on=["match_id", "start", "end"], suffixes=("1", "2"))
    games["end"] = games[["end", "known_since1", "known_since2"]].max(axis=1)
    games = games.rename(columns={"match_id": "map_uid", "won1": "team1_win"})
    return games[["map_uid", "start", "end", "players1", "players2", "team1_win"]]


def main() -> None:
    GAMES_DIR.mkdir(parents=True, exist_ok=True)
    accounts = pro_accounts()
    client = PoliteClient(API_HOST, min_interval_s=1, timeout_s=120)
    downloaded = sorted(file.stem for file in GAMES_DIR.glob("*.csv"))
    for month in pd.period_range(FIRST_MONTH, pd.Timestamp.now(), freq="M").astype(str):
        if month in downloaded[:-1]:  # the newest file can be half a month: download that one again
            continue
        games = download_month(client, month, accounts)
        games.to_csv(GAMES_DIR / f"{month}.csv", index=False)
        print(f"{month}: {games['match_id'].nunique()} games")


if __name__ == "__main__":
    main()
