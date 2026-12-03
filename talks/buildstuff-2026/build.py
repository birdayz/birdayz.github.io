#!/usr/bin/env python3
"""Assemble the Build Stuff deck into one self-contained index.html.

Fonts and the Redpanda mark are inlined, so the deck works offline.
Slides live in src/slides/*.html and are concatenated in file-name order.
"""
import base64
import pathlib
import re

d = pathlib.Path(__file__).parent
src = d / "src"

font_css = (d / "fonts" / "fonts.css").read_text()
cache = {}


def inline(m):
    p = d / "fonts" / pathlib.Path(m.group(1)).name
    data = p.read_bytes()
    if data not in cache:
        cache[data] = "data:font/woff2;base64," + base64.b64encode(data).decode()
    return "url(" + cache[data] + ")"


font_css = re.sub(r"url\((fonts/[^)]+)\)", inline, font_css)
mark = (d / "mark.dataurl").read_text().strip()

slides = "\n".join(p.read_text() for p in sorted((src / "slides").glob("*.html")))

html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>How AI Gateways Work — Build Stuff 2026</title>
<style>
{font_css}
{(src / "deck.css").read_text()}
</style>
</head>
<body>
<img id="mark-src" alt="" hidden src="{mark}">
<div id="stage">
{slides}
</div>
<script>
{(src / "deck.js").read_text()}
</script>
</body>
</html>
"""

out = d.parents[1] / "static" / "talks" / d.name / "index.html"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html)
n = len(re.findall(r'<section class="slide', slides))
print(f"{out} {len(html) // 1024} KiB, {n} slides")
