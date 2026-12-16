"""Turn one canvas artboard source (src/<Name>.dc.html, images written as @@ tokens) into a
static HTML page that opens in any browser.

Images point at the Deadlock API's public asset host (cdn_map.json), and the template loops
(<sc-for>, <sc-if>) are expanded with the data the artboard's own renderVals() returns, so
Node.js must be installed.

    python3 flatten.py Chosen ../chosen/preview.html
"""
import html
import json
import pathlib
import re
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
cdn = json.loads((HERE / "cdn_map.json").read_text())


def main(name: str, out_path: pathlib.Path) -> None:
    src = (HERE / "src" / f"{name}.dc.html").read_text()

    # 1. image tokens -> public URLs
    icon = {h["slug"]: h["icon"] for h in cdn["heroes"]}
    card = {h["slug"]: h["card"] for h in cdn["heroes"]}
    rows = [{"name": h["name"], "slug": h["slug"], "role": h["role"].capitalize(), "icon": h["icon"]} for h in cdn["heroes"]]
    rows.sort(key=lambda h: h["name"].lower())
    src = src.replace("@@HEROES_JSON@@", json.dumps(rows, separators=(",", ":")))
    src = re.sub(r"@@icon:([a-z0-9-]+)@@", lambda m: icon[m.group(1)], src)
    src = re.sub(r"@@card:([a-z0-9-]+)@@", lambda m: card[m.group(1)], src)
    src = re.sub(r"@@rank:(\d+)@@", lambda m: cdn["ranks"][m.group(1)], src)
    if "@@" in src:
        sys.exit("unresolved @@ token")

    # 2. run renderVals() with Node to get the loop data
    script = re.search(r'<script type="text/x-dc" data-dc-script[^>]*>(.*?)</script>', src, re.S).group(1)
    js = (
        "class DCLogic { constructor(){ this.props = {}; this.state = {}; } setState(){} forceUpdate(){} }\n"
        + script
        + "\nprocess.stdout.write(JSON.stringify(new Component().renderVals()));\n"
    )
    data = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)

    # 3. helmet goes to <head>, the artboard body to <body>
    title = re.search(r"<title>(.*?)</title>", src, re.S).group(1)
    xdc = src.split("<x-dc>", 1)[1].split("</x-dc>", 1)[0]
    helmet = re.search(r"<helmet>(.*?)</helmet>", xdc, re.S).group(1).strip()
    body = re.sub(r"<helmet>.*?</helmet>", "", xdc, flags=re.S).strip()

    hole = re.compile(r"\{\{\s*(\w+)\.(\w+)\s*\}\}")
    cond = re.compile(r'<sc-if value="\{\{\s*(\w+)\.(\w+)\s*\}\}"[^>]*>((?:(?!<sc-if\b).)*?)</sc-if>', re.S)

    def value(v):
        if isinstance(v, bool):
            return "true" if v else "false"
        return html.escape(str(v), quote=True)

    def render_item(tpl, var, item):
        while True:  # innermost <sc-if> first
            new = cond.sub(lambda m: (m.group(3) if item.get(m.group(2)) else "") if m.group(1) == var else m.group(0), tpl)
            if new == tpl:
                break
            tpl = new
        return hole.sub(lambda m: value(item[m.group(2)]) if m.group(1) == var else m.group(0), tpl)

    body = re.sub(
        r'<sc-for list="\{\{\s*(\w+)\s*\}\}" as="(\w+)"[^>]*>(.*?)</sc-for>',
        lambda m: "\n".join(render_item(m.group(3), m.group(2), it) for it in data[m.group(1)]),
        body,
        flags=re.S,
    )
    if "{{" in body or "<sc-" in body:
        sys.exit("a template part was not expanded")

    page = (
        "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
        f"<title>{title}</title>\n"
        "<!-- Static preview of a DLNS Predictor design, sample data only. Hero art and rank badges load from the Deadlock API's public asset host. -->\n"
        f"{helmet}\n</head>\n<body>\n{body}\n</body>\n</html>\n"
    )
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(page)
    print(f"wrote {out_path} ({len(page):,} chars); loops: " + ", ".join(f"{k}={len(v)}" for k, v in data.items()))


if __name__ == "__main__":
    main(sys.argv[1], pathlib.Path(sys.argv[2]))
