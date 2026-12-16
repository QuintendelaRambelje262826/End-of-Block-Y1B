"""Turn token sources (src/*.dc.html) into canvas artboards (canvas/project/*.dc.html).

Tokens:
  @@icon:<slug>@@   128x128 hero icon URL       (all 44 heroes)
  @@card:<slug>@@   280x380 hero card URL       (16 heroes)
  @@rank:<tier>@@   rank badge URL              (tiers 7-11)
  @@HEROES_JSON@@   JSON array of all heroes: {"name","slug","role","icon"} sorted by name

Run: python3 -I build.py [name ...]   (no names = every file in src/)
Fails loudly on unknown tokens and on rules that break silently in the canvas.
"""
import html.parser
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE / "src"
OUT = HERE / "out"
amap = json.loads((HERE / "asset_map.json").read_text())
heroes = {h["slug"]: h for h in amap["heroes"]}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr", "path", "circle", "rect", "line", "polyline", "polygon", "ellipse", "stop", "use"}


def heroes_json():
    rows = [
        {"name": h["name"], "slug": h["slug"], "role": h["role"].capitalize(), "icon": h["icon"]}
        for h in sorted(amap["heroes"], key=lambda h: h["name"].lower())
    ]
    return json.dumps(rows, separators=(",", ":"))


def sub(m):
    kind, key = m.group(1), m.group(2)
    if kind == "icon":
        return heroes[key]["icon"]
    if kind == "card":
        url = heroes[key].get("card")
        if not url:
            raise KeyError(f"no card uploaded for hero '{key}'")
        return url
    if kind == "rank":
        return amap["rank_badges"][f"rank{key}"]
    raise KeyError(kind)


class TagCheck(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.errors = [], []

    def handle_starttag(self, tag, attrs):
        if tag not in VOID:
            self.stack.append((tag, self.getpos()))

    def handle_startendtag(self, tag, attrs):
        pass

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        if not self.stack:
            self.errors.append(f"stray </{tag}> at {self.getpos()}")
            return
        if self.stack[-1][0] == tag:
            self.stack.pop()
            return
        # find it deeper: everything above was left unclosed
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                for t, pos in self.stack[i + 1:]:
                    self.errors.append(f"<{t}> opened at {pos} not closed before </{tag}>")
                del self.stack[i:]
                return
        self.errors.append(f"stray </{tag}> at {self.getpos()}")


def check(name, text):
    problems = []
    if '<script src="./support.js"></script>' not in text:
        problems.append("missing the exact support.js head line")
    if "@@" in text:
        problems.append("unreplaced @@ token left: " + re.search(r"@@[^@]*@@?", text).group(0))
    m = re.search(r"data-props='(.*?)'>", text, re.S)
    if not m:
        problems.append("no data-props='...' on the dc script")
    else:
        raw = m.group(1).replace("&amp;", "&").replace("&#39;", "'")
        try:
            props = json.loads(raw)
            if "$preview" not in props:
                problems.append("data-props has no $preview")
        except Exception as e:  # noqa: BLE001
            problems.append(f"data-props is not valid JSON: {e}")
    if "class Component extends DCLogic" not in text:
        problems.append("no `class Component extends DCLogic`")
    for bad in ("innerHTML", "appendChild", "<iframe", "<object", "<embed", "data:image", "keydown"):
        if bad in text:
            problems.append(f"forbidden: {bad}")
    for url in re.findall(r"https?://[^\s\"')]+", text):
        if not url.startswith(("https://fonts.googleapis.com/", "https://fonts.gstatic.com/")) and "slmn.gg" not in url and "deadlock-api.com" not in url:
            problems.append(f"external URL (only Google Fonts and links are allowed): {url}")
    for h in re.findall(r"\{\{([^}]*)\}\}", text):
        if re.search(r"[+\-*/!()<>=?]", h.strip().replace("$index", "")):
            problems.append(f"hole is an expression, not a dotted lookup: {{{{{h}}}}}")
    body = text.split("<x-dc>", 1)[-1].split("</x-dc>", 1)[0]
    tc = TagCheck()
    tc.feed(body)
    tc.close()
    problems += tc.errors[:10]
    problems += [f"<{t}> opened at {pos} never closed" for t, pos in tc.stack[:10]]
    for em in ("\u2014", "\u2013"):
        if em in text:
            problems.append("contains an em or en dash; the user asked for none")
    return problems


def main(names):
    OUT.mkdir(parents=True, exist_ok=True)
    files = [SRC / f"{n}.dc.html" for n in names] if names else sorted(SRC.glob("*.dc.html"))
    ok = True
    for f in files:
        text = f.read_text()
        text = text.replace("@@HEROES_JSON@@", heroes_json())
        try:
            text = re.sub(r"@@(icon|card|rank):([a-z0-9-]+)@@", sub, text)
        except KeyError as e:
            print(f"{f.name}: unknown asset {e}")
            ok = False
            continue
        problems = check(f.name, text)
        out = OUT / f.name
        out.write_text(text)
        status = "OK" if not problems else "PROBLEMS"
        print(f"{f.name}: {status} ({len(text):,} chars) -> {out}")
        for p in problems:
            print("   -", p)
        ok = ok and not problems
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main(sys.argv[1:])
