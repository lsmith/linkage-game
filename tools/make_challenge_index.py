#!/usr/bin/env python3
"""Regenerate design/challenges/INDEX.md from challenge-file frontmatter.

The index is derived, never hand-edited: one source of truth per challenge.
Run after adding a challenge or changing a status field.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CH = ROOT / "design" / "challenges"
ORDER = ["workshop", "riverworks", "drawing-office", "puppet-theatre",
         "clockworks", "fairground", "mine", "foundry", "boneyard",
         "jobsite", "orchard", "great-works"]

def frontmatter(path):
    text = path.read_text(encoding="utf-8")
    m = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    if not m:
        raise SystemExit(f"{path.name}: no frontmatter")
    fm = {}
    for line in m.group(1).splitlines():
        if ":" in line and not line.startswith(" "):
            k, v = line.split(":", 1)
            fm[k.strip()] = v.split("#")[0].strip()
    for req in ("id", "title", "theme", "linkage", "difficulty", "stage", "status"):
        if req not in fm:
            raise SystemExit(f"{path.name}: missing {req}")
    return fm

rows = []
for p in sorted(CH.glob("*.md")):
    if p.name == "INDEX.md":
        continue
    fm = frontmatter(p)
    n = int(re.search(r"-(\d+)$", fm["id"]).group(1))
    rows.append((ORDER.index(fm["theme"]), n, fm, p.name))

rows.sort()
lines = [
    "# Challenge index",
    "",
    f"Derived from frontmatter by `tools/make_challenge_index.py` — do not",
    f"hand-edit. {len(rows)} challenges.",
    "",
    "| id | title | theme | linkage | power | diff | stage | new knob | status |",
    "|---|---|---|---|---|---|---|---|---|",
]
for _, _, fm, fname in rows:
    lines.append(
        f"| [{fm['id']}]({fname}) | {fm['title']} | {fm['theme']} | "
        f"{fm['linkage']} | {fm.get('power','')} | {fm['difficulty']} | "
        f"{fm['stage']} | {fm.get('new-knob','')} | {fm['status']} |")
lines.append("")
(CH / "INDEX.md").write_text("\n".join(lines), encoding="utf-8")
print(f"wrote INDEX.md with {len(rows)} challenges")
