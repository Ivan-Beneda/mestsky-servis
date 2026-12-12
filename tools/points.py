"""Produce a local snapshot of public collection points. Python 3.11+."""

import hashlib
import json
import re
import sys
from pathlib import Path

TYPES = ["Plastic", "Paper", "Glass", "Residual"]
INPUT_SHA = "3cadd2e1ca03c170fdae047ace6226a6a6377540a3cd4cae2e07fa2f6651fe0e"
OUTPUT = Path(__file__).resolve().parents[1] / "web" / "points.js"


def derive(source):
    digest = hashlib.sha256(source).hexdigest()
    if digest != INPUT_SHA:
        raise ValueError("Feed changed. Review new category codes and snapshot date before release.")
    data = json.loads(source)
    points, seen = [], set()
    for feature in data["features"]:
        if feature["geometry"]["type"] != "Point":
            raise ValueError("Expected collection points")
        ln, lt = feature["geometry"]["coordinates"]
        if not (17.549 < ln < 17.625 and 48.350 < lt < 48.397):
            raise ValueError("Outside map")
        row = feature["properties"]
        name = row["name"].removeprefix("Kontajnery ").strip()
        if not re.fullmatch(r"[\w .,/()\-]{1,60}", name) or name in seen:
            raise ValueError("Review collection point names")
        seen.add(name)
        levels = [None] * 4
        for item in row["bins"]:
            index = TYPES.index(item["type"])
            level, litres = item["level"], item["volume"]
            if levels[index] is not None or not 0 <= level <= 100 or not 0 < litres <= 100000:
                raise ValueError("Unexpected bin")
            levels[index] = [level, litres]
        # Only the public label, position and four types of readings are used.
        points.append([name, round(lt, 6), round(ln, 6), levels])
    points.sort(key=lambda r: r[0])
    rows = ",\n".join("  " + json.dumps(row, ensure_ascii=False) for row in points)
    return (
        "// Mesto Trnava, CC BY 4.0. Normalised public collection points.\n"
        "// https://opendata.trnava.sk/sk/dataset/kontajnerove-hniezda\n"
        "export const retrieved = '2026-12-12T15:07:43Z';\n"
        "// prettier-ignore\nexport const points = [\n" + rows + "\n];\n"
    )


if __name__ == "__main__":
    text = derive(Path(sys.argv[1]).read_bytes())
    prior = OUTPUT.read_text("utf-8") if OUTPUT.exists() else None
    if text != prior:
        OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    if text != OUTPUT.read_text("utf-8"):
        raise OSError("Output verification failed")
    print("Verified", OUTPUT.name, len(text))
