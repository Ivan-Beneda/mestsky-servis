"""Make a self-contained SVG from the public Overpass extract.

Source: © OpenStreetMap contributors, ODbL 1.0.
The collection-point layer is kept separate and projected by the browser.
"""
import hashlib
import json
import math
import sys
from collections import defaultdict
from html import escape
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "web" / "map.svg"
SOURCE = "4d171b32e6030805693209c122894c7e5d2e984469bb81fec57b91e37488124f"
WEST, EAST, SOUTH, NORTH = 17.549, 17.625, 48.350, 48.397
WIDTH, HEIGHT = 1000, 930


def project(p):
    return (
        round((p["lon"] - WEST) / (EAST - WEST) * WIDTH, 1),
        round((NORTH - p["lat"]) / (NORTH - SOUTH) * HEIGHT, 1),
    )


def kind(tags):
    if tags.get("natural") == "water":
        return "water"
    if tags.get("waterway"):
        return "river"
    if tags.get("railway") == "rail":
        return "track"
    if tags.get("highway"):
        return {"primary": "artery", "trunk": "artery", "motorway": "artery",
                "secondary": "avenue", "tertiary": "avenue",
                "pedestrian": "walk"}.get(tags["highway"], "street")
    return "park"


def prepare(raw):
    if hashlib.sha256(raw).hexdigest() != SOURCE:
        raise ValueError("Check geometry extent and date before replacing the map")
    geo = json.loads(raw)
    layers, names = defaultdict(list), defaultdict(list)
    for way in geo["elements"]:
        if way["type"] != "way" or not way["geometry"]:
            continue
        tags = way.get("tags", {})
        layer = kind(tags)
        coords = [project(p) for p in way["geometry"]]
        if len(coords) < 2:
            continue
        parts = ["M"] + [f"{x:g} {y:g}" for x, y in coords]
        if layer in {"park", "water"}:
            if coords[0] != coords[-1]:
                continue
            parts.append("Z")
        layers[layer].append(" ".join(parts))
        if layer in {"artery", "avenue"} and tags.get("name"):
            names[tags["name"]].append(coords)
    return layers, names, geo["osm3s"]["timestamp_osm_base"]


def labels(names):
    taken = []
    output = []
    for name in sorted(names, key=lambda n: sum(len(segment) for segment in names[n]), reverse=True):
        candidates = []
        for coords in names[name]:
            a, b = coords[0], coords[-1]
            span = math.dist(a, b)
            x, y = (a[0] + b[0])/2, (a[1] + b[1])/2
            if span < 53 or not (60 < x < 940 and 45 < y < 885):
                continue
            angle = math.degrees(math.atan2(b[1]-a[1], b[0]-a[0]))
            candidates.append((span, x, y, (angle + 90) % 180 - 90))
        for _, x, y, angle in sorted(candidates, reverse=True):
            if any(math.dist((x, y), old) < 135 for old in taken):
                continue
            taken.append((x, y))
            output.append(f'<text transform="translate({x:.1f} {y:.1f}) rotate({angle:.1f})" y="-6">{escape(name)}</text>')
            break
    return output


def draw(raw):
    layers, roads, stamp = prepare(raw)
    output = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 930">',
        '<title>Trnava · © OpenStreetMap contributors</title>',
        f'<desc>Extract {stamp}. Simplified linework, ODbL 1.0. https://www.openstreetmap.org/copyright</desc>',
        '<defs>',
    ]
    for key, paths in sorted(layers.items()):
        output.append(f'<path id="{key}" d="{" ".join(paths)}"/>')
    output.extend([
        '</defs><rect width="1000" height="930" fill="#e9e9e3"/>',
        '<use href="#park" fill="#cfe0c8"/>',
        '<use href="#water" fill="#a3d2e1"/>',
        '<g fill="none" stroke-linecap="round" stroke-linejoin="round">',
        '<use href="#river" stroke="#92ccdf" stroke-width="4"/>',
        '<use href="#track" stroke="#c3c4c0" stroke-width="2.1"/>',
        '<use href="#track" stroke="#999d9e" stroke-width=".8" stroke-dasharray="4 4"/>',
    ])
    for key, width, border, surface in [
        ("walk", 2.4, "#dcdcd5", "#f8f6f1"),
        ("street", 3.8, "#d4d7d4", "#fcfcfb"),
        ("avenue", 6.7, "#c8cfcd", "#ffffff"),
        ("artery", 8.5, "#cec9b7", "#fbf5dc"),
    ]:
        output.extend([
            f'<use href="#{key}" stroke="{border}" stroke-width="{width+1}"/>',
            f'<use href="#{key}" stroke="{surface}" stroke-width="{width}"/>',
        ])
    output.append('</g><g font-family="Arial,sans-serif" fill="#566469" stroke="#ffffff" stroke-width="3" paint-order="stroke" font-size="12" text-anchor="middle" font-weight="550">')
    output.extend(labels(roads))
    output.append('</g></svg>')
    return '\n'.join(output) + '\n'


if __name__ == "__main__":
    text = draw(Path(sys.argv[1]).read_bytes())
    prior = OUT.read_text("utf-8") if OUT.exists() else None
    if prior != text:
        OUT.write_text(text, encoding="utf-8", newline="\n")
    if OUT.read_text("utf-8") != text:
        raise OSError("Output verification failed")
    print("Verified", OUT.name, len(text))
