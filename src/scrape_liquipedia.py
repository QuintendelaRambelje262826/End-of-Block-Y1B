"""Step 1: download the wikitext of every Deadlock tournament page on Liquipedia.

Which pages: every article that uses the {{Match}} template (that's where the
match results live), plus their parent pages when the infobox (dates, tier,
prize pool) sits on the parent instead of the subpage.

Output: data/raw/liquipedia_pages.jsonl, one JSON object per page:
    {"title", "pageid", "revid", "timestamp", "wikitext"}

It also resolves every team name to its Liquipedia team page, because the same team
can be written several ways ('C9' and 'Cloud9'). Output: data/raw/liquipedia_team_redirects.json

Run from the project folder:  python src/scrape_liquipedia.py  [--refresh]
It makes about 35 requests and takes a minute or two (Liquipedia allows 1 request per 2 s).
"""

from __future__ import annotations

import argparse
import json
import re

from http_client import PROJECT_DIR, PoliteClient

API_PATH = "/deadlock/api.php"
OUT_FILE = PROJECT_DIR / "data" / "raw" / "liquipedia_pages.jsonl"
TEAMS_FILE = PROJECT_DIR / "data" / "raw" / "liquipedia_team_redirects.json"
BATCH_SIZE = 50  # MediaWiki's maximum number of titles per query


def list_pages_using(client: PoliteClient, template: str) -> list[str]:
    """All main-namespace pages that transclude `template`, following continuation."""
    titles: list[str] = []
    params = {
        "action": "query",
        "list": "embeddedin",
        "eititle": template,
        "einamespace": 0,
        "eilimit": 500,
        "format": "json",
    }
    while True:
        data = client.get_json(API_PATH, params)
        titles += [page["title"] for page in data["query"]["embeddedin"]]
        if "continue" not in data:
            return titles
        params.update(data["continue"])


def fetch_wikitext(client: PoliteClient, titles: list[str]) -> list[dict]:
    """Latest revision text of each title, 50 titles per request."""
    pages: list[dict] = []
    for start in range(0, len(titles), BATCH_SIZE):
        batch = titles[start : start + BATCH_SIZE]
        params = {
            "action": "query",
            "prop": "revisions",
            "rvprop": "ids|timestamp|content",
            "rvslots": "main",
            "titles": "|".join(batch),
            "format": "json",
            "formatversion": 2,
        }
        while True:
            data = client.get_json(API_PATH, params)
            for page in data["query"]["pages"]:
                if page.get("missing") or "revisions" not in page:
                    continue
                rev = page["revisions"][0]
                pages.append(
                    {
                        "title": page["title"],
                        "pageid": page["pageid"],
                        "revid": rev["revid"],
                        "timestamp": rev["timestamp"],
                        "wikitext": rev["slots"]["main"]["content"],
                    }
                )
            # Large batches can be split by the server: keep asking until done.
            if "continue" not in data:
                break
            params.update(data["continue"])
        print(f"  fetched {min(start + BATCH_SIZE, len(titles))}/{len(titles)} titles")
    return pages


def parent_titles(title: str) -> list[str]:
    """'A/B/C' -> ['A/B', 'A']"""
    parts = title.split("/")
    return ["/".join(parts[:i]) for i in range(len(parts) - 1, 0, -1)]


def main(refresh: bool = False) -> None:
    client = PoliteClient("liquipedia.net", min_interval_s=2.1)

    if OUT_FILE.exists() and not refresh:
        print(f"Using cached {OUT_FILE.relative_to(PROJECT_DIR)} (pass --refresh to download again)")
        pages = [json.loads(line) for line in OUT_FILE.open(encoding="utf-8")]
    else:
        pages = download_pages(client)

    if TEAMS_FILE.exists() and not refresh:
        print(f"Using cached {TEAMS_FILE.relative_to(PROJECT_DIR)}")
    else:
        names = sorted({name for page in pages for name in team_names_in(page["wikitext"])})
        print(f"Resolving {len(names)} team names to their Liquipedia team pages...")
        redirects = resolve_titles(client, names)
        TEAMS_FILE.write_text(json.dumps(redirects, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"  {sum(a != b for a, b in redirects.items())} names point to a differently named team page")


def download_pages(client: PoliteClient) -> list[dict]:
    print("Listing pages that contain matches...")
    match_pages = sorted(set(list_pages_using(client, "Template:Match")))
    print(f"  {len(match_pages)} pages")

    print("Downloading wikitext...")
    pages = fetch_wikitext(client, match_pages)

    # Subpages such as 'Event/Group Stage' often have no infobox; get the parents.
    have = {p["title"] for p in pages}
    missing_parents = sorted(
        {parent for p in pages if "{{Infobox league" not in p["wikitext"] for parent in parent_titles(p["title"])} - have
    )
    if missing_parents:
        print(f"Downloading {len(missing_parents)} parent pages for infobox data...")
        pages += fetch_wikitext(client, missing_parents)

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    with OUT_FILE.open("w", encoding="utf-8") as f:
        for page in sorted(pages, key=lambda p: p["title"]):
            f.write(json.dumps(page, ensure_ascii=False) + "\n")
    print(f"Saved {len(pages)} pages to {OUT_FILE.relative_to(PROJECT_DIR)}")
    return pages


def team_names_in(wikitext: str) -> set[str]:
    """Team names used in {{TeamOpponent|X}}, {{Opponent|X}} and {{TeamCard|team=X}}."""
    found = re.findall(r"\{\{\s*(?:TeamOpponent|Opponent)\s*\|\s*([^|}=\n]+?)\s*[|}\n]", wikitext)
    found += re.findall(r"\|\s*team\s*=\s*([^|}\n]+?)\s*[|}\n]", wikitext)
    return {name for name in found if name.strip()}


def resolve_titles(client: PoliteClient, names: list[str]) -> dict[str, str]:
    """Follow redirects: {'C9': 'Cloud9', ...}. Names without a page map to themselves.

    Team templates such as {{TeamOpponent|c9}} accept short names, so the same team can
    appear under several names; the wiki redirects all of them to the team's page.
    """
    resolved = {}
    for start in range(0, len(names), BATCH_SIZE):
        batch = names[start : start + BATCH_SIZE]
        data = client.get_json(
            API_PATH,
            {"action": "query", "titles": "|".join(batch), "redirects": 1, "format": "json", "formatversion": 2},
        )["query"]
        normalized = {n["from"]: n["to"] for n in data.get("normalized", [])}
        redirects = {r["from"]: r["to"] for r in data.get("redirects", [])}
        existing = {p["title"] for p in data.get("pages", []) if not p.get("missing") and not p.get("invalid")}
        for name in batch:
            title = normalized.get(name, name)
            title = redirects.get(title, title)
            resolved[name] = title if title in existing else name
    return resolved


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Download Deadlock tournament pages from Liquipedia.")
    parser.add_argument("--refresh", action="store_true", help="download again instead of using the cache")
    main(parser.parse_args().refresh)
