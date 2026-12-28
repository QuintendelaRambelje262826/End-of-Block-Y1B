"""Step 2: turn the raw Liquipedia wikitext into tidy CSV tables.

Input:  data/raw/liquipedia_pages.jsonl   (from scrape_liquipedia.py)
Output (data/processed/):
    tournaments.csv  one row per tournament (infobox data, is_dlns flag)
    series.csv       one row per series/match (Bo1/Bo3/...) between two teams
    maps.csv         one row per played map: teams, sides, heroes, bans, winner, match_id
    rosters.csv      one row per (tournament, team, person) from the participants section

Only 6v6 team matches are kept (1v1 and 2v2 side events are skipped).
"""

from __future__ import annotations

import json
import re
from collections import Counter
from datetime import datetime, timedelta, timezone

import pandas as pd

from deadlock_api import HEROES_FILE, hero_name_lookup
from http_client import PROJECT_DIR
from wikitext import Template, clean, find_templates, first_template, strip_markup

RAW_PAGES = PROJECT_DIR / "data" / "raw" / "liquipedia_pages.jsonl"
TEAMS_FILE = PROJECT_DIR / "data" / "raw" / "liquipedia_team_redirects.json"
OUT_DIR = PROJECT_DIR / "data" / "processed"

DLNS_SERIES = "deadlock night shift"

# UTC offsets (hours) for the {{Abbr/XYZ}} time zones used on the wiki.
TZ_OFFSETS = {
    "UTC": 0, "GMT": 0, "WET": 0, "BST": 1, "CET": 1, "CEST": 2, "EET": 2, "EEST": 3, "MSK": 3,
    "IST": 5.5, "ICT": 7, "WIB": 7, "SGT": 8, "PHT": 8, "HKT": 8, "AWST": 8, "KST": 9, "JST": 9,
    "ACST": 9.5, "AEST": 10, "AEDT": 11, "NZST": 12, "NZDT": 13,
    "BRT": -3, "ART": -3, "EST": -5, "EDT": -4, "CST": -6, "CDT": -5, "MST": -7, "MDT": -6,
    "PST": -8, "PDT": -7,
}

# Liquipedia spellings that don't match the official hero name (keys are normalised:
# lowercase, letters/digits only). Internal names like 'doorman' or 'magician' are
# also recognised automatically, see `build_hero_lookup`.
HERO_ALIASES = {
    "geist": "Lady Geist",
    "mo": "Mo & Krill",
    "mok": "Mo & Krill",
    "talon": "Grey Talon",
    "harrow": "Nurse Harrow",
    "danny": "Deadman Danny",
    "deadman": "Deadman Danny",
    "tms": "Sinclair",
    "themagnificentsinclair": "Sinclair",
    "viper": "Vyper",
}


# --------------------------------------------------------------------------- helpers

def parse_datetime(raw: str) -> datetime | None:
    """'2026-10-14 20:30 {{Abbr/UTC}}' -> aware datetime in UTC (date-only -> 00:00 UTC)."""
    if not raw:
        return None
    tz = re.search(r"Abbr/([A-Z]+)", raw)
    text = re.sub(r"\{\{.*?\}\}", "", raw).strip()
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})(?:\D+(\d{1,2}):(\d{2}))?", text)
    if not m:
        for fmt in ("%B %d, %Y - %H:%M", "%B %d, %Y %H:%M", "%B %d, %Y"):
            try:
                dt = datetime.strptime(re.sub(r"\s+", " ", text), fmt)
                break
            except ValueError:
                dt = None
        if dt is None:
            return None
    else:
        year, month, day, hour, minute = m.groups()
        dt = datetime(int(year), int(month), int(day), int(hour or 0), int(minute or 0))
    offset = TZ_OFFSETS.get(tz.group(1), 0) if tz else 0
    return (dt - timedelta(hours=offset)).replace(tzinfo=timezone.utc)


def parse_length(raw: str) -> float | None:
    """'28:36' -> 1716 seconds."""
    m = re.match(r"^(?:(\d+):)?(\d+):(\d{2})$", raw.strip())
    if not m:
        return None
    hours, minutes, seconds = (int(x) if x else 0 for x in m.groups())
    return hours * 3600 + minutes * 60 + seconds


def to_int(raw: str) -> int | None:
    raw = raw.strip()
    return int(raw) if raw.isdigit() else None


def normalise_side(raw: str) -> str:
    raw = raw.strip().lower()
    return raw if raw in ("amber", "sapphire") else ""


# --------------------------------------------------------------------------- tournaments

INFOBOX_FIELDS = [
    "name", "tickername", "series", "organizer", "liquipediatier", "liquipediatiertype", "type",
    "country", "region", "sdate", "edate", "date", "patch", "prizepoolusd", "format", "team_number",
]


def parse_infobox(wikitext: str) -> dict | None:
    box = first_template(wikitext, {"Infobox league"})
    if box is None:
        return None
    info = {k: strip_markup(box.get(k)) for k in INFOBOX_FIELDS}
    info["series"] = info["series"] or strip_markup(box.get("series2"))
    return info


def tournament_rows(pages: dict[str, str]) -> dict[str, dict]:
    infos = {title: parse_infobox(text) for title, text in pages.items()}
    rows = {}
    for title, info in infos.items():
        if info is None:
            continue
        start = parse_datetime(info["sdate"] or info["date"])
        end = parse_datetime(info["edate"] or info["date"] or info["sdate"])
        series_text = f"{info['series']} {info['organizer']} {title}".lower()
        rows[title] = {
            "tournament": title,
            "name": info["name"] or title,
            "series": info["series"],
            "organizer": info["organizer"],
            "tier": to_int(info["liquipediatier"]),
            "tier_type": info["liquipediatiertype"],
            "type": info["type"],
            "country": info["country"] or info["region"],
            "start_date": start.date().isoformat() if start else None,
            "end_date": end.date().isoformat() if end else None,
            "patch": info["patch"],
            "prize_pool_usd": pd.to_numeric(info["prizepoolusd"].replace(",", ""), errors="coerce"),
            "format": info["format"],
            "is_dlns": DLNS_SERIES in series_text,
        }
    return rows


def find_tournament(title: str, tournaments: dict[str, dict]) -> str | None:
    """The page itself or its nearest parent page that has an infobox."""
    parts = title.split("/")
    for i in range(len(parts), 0, -1):
        candidate = "/".join(parts[:i])
        if candidate in tournaments:
            return candidate
    return None


# --------------------------------------------------------------------------- matches

def opponent_name(raw: str) -> tuple[str, int | None] | None:
    """'{{TeamOpponent|Leviathan|score=2}}' -> ('Leviathan', 2). None if not a team."""
    tpl = first_template(raw, {"TeamOpponent", "Opponent", "LiteralOpponent", "SoloOpponent", "2Opponent"})
    if tpl is None or tpl.name.lower() not in ("teamopponent", "opponent"):
        return None
    name = (tpl.args[0] if tpl.args else tpl.get("template")).strip()
    if not name or name.lower() in ("tbd", "tba", "bye"):
        return None
    score = tpl.get("score")
    return name, int(score) if score.lstrip("-").isdigit() else None


def section_heading(text: str, pos: int) -> str:
    """Closest '== Heading ==' before position `pos`."""
    headings = list(re.finditer(r"^(={2,4})\s*([^=\n]+?)\s*\1\s*$", text[:pos], re.M))
    return strip_markup(headings[-1].group(2)) if headings else ""


def match_context(text: str, match: Template, containers: list[Template]) -> tuple[str, str]:
    """(key like 'R2M1', header like 'Finals') of a match inside a Bracket/Matchlist."""
    key_m = re.search(r"\|\s*([A-Za-z0-9]+)\s*=\s*$", text[max(0, match.start - 40) : match.start])
    key = key_m.group(1) if key_m else ""
    header = ""
    parent = next((c for c in containers if c.start < match.start < c.end), None)
    if parent is not None:
        header = strip_markup(parent.get(f"{key}header")) or strip_markup(parent.get("title"))
        if not header and key.startswith("R") and "M" in key:
            # Bracket headers are often only set on the first match of a round.
            round_prefix = key.split("M")[0]
            header = strip_markup(parent.get(f"{round_prefix}M1header"))
    return key, header


def parse_map(raw: str, hero_lookup: dict[str, str], unknown_heroes: Counter) -> dict | None:
    tpl = first_template(raw, {"Map"})
    if tpl is None:
        return None
    winner = tpl.get("winner").strip()
    if winner not in ("1", "2"):
        return None  # skipped / not played / not finished yet

    def heroes(prefix: str) -> list[str]:
        names = []
        for i in range(1, 10):
            raw_name = strip_markup(tpl.get(f"{prefix}{i}"))
            if not raw_name:
                continue
            key = normalise_hero_key(raw_name)
            hero = hero_lookup.get(key)
            if hero is None:
                unknown_heroes[raw_name] += 1
                hero = raw_name.title()
            names.append(hero)
        return names

    return {
        "team1_side": normalise_side(tpl.get("team1side")),
        "team2_side": normalise_side(tpl.get("team2side")),
        "t1_heroes": heroes("t1h"),
        "t2_heroes": heroes("t2h"),
        "t1_bans": heroes("t1b"),
        "t2_bans": heroes("t2b"),
        "winner": int(winner),
        "length_s": parse_length(tpl.get("length")),
        "match_id": to_int(tpl.get("matchid")),
        "vod": tpl.get("vod"),
    }


def normalise_hero_key(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", name.lower().replace("&", "and"))


def build_hero_lookup() -> dict[str, str]:
    """normalised spelling -> official hero name, using names, internal names and aliases."""
    lookup = {normalise_hero_key(k): v for k, v in HERO_ALIASES.items()}
    for hero in json.loads(HEROES_FILE.read_text(encoding="utf-8")):
        if hero["name"].startswith("hero_"):
            continue  # unreleased test heroes
        lookup.setdefault(normalise_hero_key(hero["class_name"].removeprefix("hero_")), hero["name"])
        lookup[normalise_hero_key(hero["name"])] = hero["name"]
    return lookup


def parse_matches(title: str, text: str, hero_lookup: dict[str, str], unknown_heroes: Counter):
    containers = find_templates(text, {"Bracket", "Matchlist", "SingleMatch"})
    series, maps = [], []
    for match in find_templates(text, {"Match"}):
        opp1 = opponent_name(match.get("opponent1"))
        opp2 = opponent_name(match.get("opponent2"))
        if opp1 is None or opp2 is None:
            continue
        key, header = match_context(text, match, containers)
        series_uid = f"{title}#{match.start}"
        when = parse_datetime(match.get("date"))
        played = []
        for n in range(1, 10):
            parsed = parse_map(match.get(f"map{n}"), hero_lookup, unknown_heroes) if match.get(f"map{n}") else None
            if parsed:
                played.append((n, parsed))

        t1_maps = sum(1 for _, m in played if m["winner"] == 1)
        t2_maps = sum(1 for _, m in played if m["winner"] == 2)
        score1 = opp1[1] if opp1[1] is not None else t1_maps
        score2 = opp2[1] if opp2[1] is not None else t2_maps
        match_winner = match.get("winner").strip()
        if match_winner not in ("1", "2"):
            match_winner = "1" if score1 > score2 else "2" if score2 > score1 else ""
        if not match_winner:
            continue  # not played yet

        common = {
            "series_uid": series_uid,
            "page": title,
            "stage": section_heading(text, match.start),
            "bracket_key": key,
            "round": header,
            "datetime_utc": when.isoformat() if when else None,
            "bestof": to_int(match.get("bestof")),
            "team1": opp1[0],
            "team2": opp2[0],
        }
        series.append(
            common
            | {
                "team1_score": score1,
                "team2_score": score2,
                "winner": int(match_winner),
                "walkover": bool(match.get("walkover")) or (score1 < 0 or score2 < 0),
                "maps_with_data": len(played),
            }
        )
        for n, m in played:
            maps.append(
                {"map_uid": f"{series_uid}#map{n}", **common, "map_number": n}
                | {k: v for k, v in m.items() if not k.startswith(("t1_", "t2_"))}
                | {f"t1_hero{i + 1}": h for i, h in enumerate(m["t1_heroes"][:6])}
                | {f"t2_hero{i + 1}": h for i, h in enumerate(m["t2_heroes"][:6])}
                | {"t1_bans": ";".join(m["t1_bans"]), "t2_bans": ";".join(m["t2_bans"])}
            )
    return series, maps


# --------------------------------------------------------------------------- rosters

def parse_rosters(title: str, text: str) -> list[dict]:
    rows = []
    # Older pages: {{TeamCard|team=X|p1=..|p2=..|s1=..|c=..}}
    for card in find_templates(text, {"TeamCard"}):
        team = strip_markup(card.get("team"))
        if not team:
            continue
        for key, value in card.kwargs.items():
            role = {"p": "player", "s": "substitute", "c": "coach"}.get(re.sub(r"\d+$", "", key))
            if role and re.fullmatch(r"[psc]\d*", key) and strip_markup(value):
                rows.append({"page": title, "team": team, "person": strip_markup(value), "role": role})
    # Newer pages: {{TeamParticipants|{{TeamOpponent|X|players={{Persons|{{Person|name}}...}}}}}}
    for block in find_templates(text, {"TeamParticipants"}):
        block_text = text[block.start : block.end]
        for opp in find_templates(block_text, {"TeamOpponent", "Opponent"}):
            team = (opp.args[0] if opp.args else "").strip()
            if not team:
                continue
            for person in find_templates(opp.get("players"), {"Person"}):
                name = (person.args[0] if person.args else "").strip()
                if name:
                    role = person.get("role") or ("staff" if person.get("type") == "staff" else "player")
                    rows.append({"page": title, "team": team, "person": name, "role": role.lower()})
    return rows


# --------------------------------------------------------------------------- teams

def canonical_team_names(names: list[str]) -> dict[str, str]:
    """One name per team.

    1. Follow Liquipedia redirects ('C9' -> 'Cloud9', old name -> new name after a rebrand),
       saved by scrape_liquipedia.py.
    2. Merge leftover case variants ('leviathan', 'Leviathan ') into the most common spelling.
    """
    redirects = json.loads(TEAMS_FILE.read_text(encoding="utf-8")) if TEAMS_FILE.exists() else {}
    resolved = {n: redirects.get(n.strip(), n.strip()) for n in set(names)}
    counts = Counter(resolved[n] for n in names)
    best: dict[str, str] = {}
    for name, _ in counts.most_common():
        best.setdefault(name.casefold(), name)
    return {n: best[resolved[n].casefold()] for n in set(names)}


# --------------------------------------------------------------------------- main

def main() -> None:
    pages = {}
    with RAW_PAGES.open(encoding="utf-8") as f:
        for line in f:
            page = json.loads(line)
            pages[page["title"]] = clean(page["wikitext"])

    hero_name_lookup()  # downloads data/raw/heroes.json on first run
    hero_lookup = build_hero_lookup()
    tournaments = tournament_rows(pages)

    all_series, all_maps, rosters = [], [], []
    unknown_heroes: Counter = Counter()
    for title, text in pages.items():
        series, maps = parse_matches(title, text, hero_lookup, unknown_heroes)
        all_series += series
        all_maps += maps
        rosters += parse_rosters(title, text)

    series_df = pd.DataFrame(all_series)
    maps_df = pd.DataFrame(all_maps)
    rosters_df = pd.DataFrame(rosters).drop_duplicates()
    tournaments_df = pd.DataFrame(tournaments.values())

    # Attach tournament info; fall back to the tournament date when a match has none.
    for df in (series_df, maps_df, rosters_df):
        df["tournament"] = df["page"].map(lambda t: find_tournament(t, tournaments))
    tinfo = tournaments_df.set_index("tournament")
    for df in (series_df, maps_df):
        for col in ("is_dlns", "tier", "tier_type", "patch"):
            df[col] = df["tournament"].map(tinfo[col])
        df["is_dlns"] = df["is_dlns"].fillna(False).astype(bool)
        fallback = df["tournament"].map(tinfo["end_date"])
        df["date_from_tournament"] = df["datetime_utc"].isna()
        df["datetime_utc"] = df["datetime_utc"].fillna(fallback.map(lambda d: f"{d}T00:00:00+00:00" if isinstance(d, str) else None))

    # Same team spelled differently on different pages -> one name.
    team_map = canonical_team_names(list(series_df["team1"]) + list(series_df["team2"]) + list(rosters_df["team"]))
    for df, cols in ((series_df, ["team1", "team2"]), (maps_df, ["team1", "team2"]), (rosters_df, ["team"])):
        for col in cols:
            df[col] = df[col].map(team_map)

    series_df = series_df.sort_values(["datetime_utc", "page", "bracket_key"]).reset_index(drop=True)
    maps_df = maps_df.sort_values(["datetime_utc", "page", "bracket_key", "map_number"]).reset_index(drop=True)
    maps_df["match_id"] = maps_df["match_id"].astype("Int64")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    tournaments_df.to_csv(OUT_DIR / "tournaments.csv", index=False)
    series_df.to_csv(OUT_DIR / "series.csv", index=False)
    maps_df.to_csv(OUT_DIR / "maps.csv", index=False)
    rosters_df.to_csv(OUT_DIR / "rosters.csv", index=False)

    print(f"tournaments: {len(tournaments_df)} ({tournaments_df['is_dlns'].sum()} Night Shift)")
    print(f"series:      {len(series_df)} ({series_df['is_dlns'].sum()} Night Shift)")
    print(f"maps:        {len(maps_df)} ({maps_df['is_dlns'].sum()} Night Shift), "
          f"{maps_df['t1_hero1'].notna().sum()} with heroes, {maps_df['match_id'].notna().sum()} with match_id")
    print(f"rosters:     {len(rosters_df)} rows")
    if unknown_heroes:
        print("Unrecognised hero names (add to HERO_ALIASES):", dict(unknown_heroes.most_common(20)))


if __name__ == "__main__":
    main()
