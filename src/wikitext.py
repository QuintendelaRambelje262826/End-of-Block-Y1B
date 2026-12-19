"""Just enough of a MediaWiki template parser for Liquipedia tournament pages.

Liquipedia stores results as nested templates, e.g.

    {{Match|bestof=3
        |opponent1={{TeamOpponent|Leviathan}}
        |map1={{Map|t1h1=shiv|...|winner=1|matchid=116932951}}
    }}

`find_templates` locates templates by name (handling nesting) and
`parse_template` turns one into a name, positional args and named args.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

COMMENT_RE = re.compile(r"<!--.*?-->", re.S)
REF_RE = re.compile(r"<ref[^>/]*>.*?</ref>|<ref[^>]*/>", re.S)


def clean(text: str) -> str:
    """Remove HTML comments (rosters for future events are often commented out) and refs."""
    return REF_RE.sub("", COMMENT_RE.sub("", text))


@dataclass
class Template:
    name: str
    args: list[str] = field(default_factory=list)  # positional arguments
    kwargs: dict[str, str] = field(default_factory=dict)  # named arguments
    start: int = 0  # position in the source text
    end: int = 0

    def get(self, key: str, default: str = "") -> str:
        return self.kwargs.get(key, default)


def _matching_close(text: str, start: int) -> int:
    """Index just past the '}}' that closes the '{{' at `start` (or -1)."""
    depth = 0
    i = start
    while i < len(text) - 1:
        pair = text[i : i + 2]
        if pair == "{{":
            depth += 1
            i += 2
        elif pair == "}}":
            depth -= 1
            i += 2
            if depth == 0:
                return i
        else:
            i += 1
    return -1


def _split_top_level(inner: str) -> list[str]:
    """Split on '|' that are not inside nested {{...}} or [[...]]."""
    parts, depth, buf, i = [], 0, [], 0
    while i < len(inner):
        pair = inner[i : i + 2]
        if pair in ("{{", "[["):
            depth += 1
            buf.append(pair)
            i += 2
        elif pair in ("}}", "]]"):
            depth -= 1
            buf.append(pair)
            i += 2
        elif inner[i] == "|" and depth == 0:
            parts.append("".join(buf))
            buf = []
            i += 1
        else:
            buf.append(inner[i])
            i += 1
    parts.append("".join(buf))
    return parts


def parse_template(source: str, start: int = 0, end: int | None = None) -> Template:
    """Parse the template text '{{Name|a|key=value}}'."""
    end = len(source) if end is None else end
    inner = source[start + 2 : end - 2]
    parts = _split_top_level(inner)
    tpl = Template(name=parts[0].strip(), start=start, end=end)
    for part in parts[1:]:
        key, sep, value = part.partition("=")
        if sep and "{{" not in key and "[[" not in key:
            tpl.kwargs[key.strip()] = value.strip()
        else:
            tpl.args.append(part.strip())
    return tpl


def find_templates(text: str, names: set[str]) -> list[Template]:
    """Every template (at any nesting depth) whose name is in `names` (case-insensitive)."""
    wanted = {n.lower() for n in names}
    found = []
    for m in re.finditer(r"\{\{\s*([^{}|\n]+?)\s*(?=[|}\n])", text):
        if m.group(1).strip().lower() not in wanted:
            continue
        end = _matching_close(text, m.start())
        if end != -1:
            found.append(parse_template(text, m.start(), end))
    return found


def first_template(text: str, names: set[str]) -> Template | None:
    found = find_templates(text, names)
    return found[0] if found else None


def strip_markup(value: str) -> str:
    """'[[Page|Shown]]' -> 'Shown', drop remaining templates and bold/italics."""
    value = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", value)
    value = re.sub(r"\{\{[^{}]*\}\}", "", value)
    return value.replace("'''", "").replace("''", "").strip()
