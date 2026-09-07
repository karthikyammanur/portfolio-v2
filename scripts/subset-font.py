"""
Re-subset Archivo. Run when the set of characters the site uses changes.

    python scripts/subset-font.py

Why this exists as a committed script rather than a one-off binary edit: the
woff2 in public/fonts/ is a build artifact of a specific upstream release and a
specific codepoint list. Without the recipe, the next person who needs one more
glyph has to reverse-engineer which subset produced the file, and the safe
choice from there is shipping the full 653-glyph master.

WHY U+2192 AND NOT U+2197
design-system.md section 11 lists both the north-east arrow and the right arrow
as part of the control vocabulary. Archivo does not draw U+2197 at any weight --
verified against the full OFL master, which has 653 codepoints and no arrowupright
glyph -- so the northeast arrow can only ever render from a fallback font, at a
different weight and on different metrics, next to Archivo text. U+2192 exists in
the master and is what ships.

METRICS ARE UNCHANGED BY THIS SCRIPT
upem 1000, ascent 878, descent -210, line gap 0, identical to the file it
replaces. The size-adjust and ascent-override values in tokens.css that make the
Arial fallback metric-compatible were computed from those numbers and stay
correct. If a future run changes them, that math has to be redone -- the script
asserts they have not.

ORDER MATTERS: subset first, then pin the axis. Instancing before subsetting
raises KeyError: 'CR' out of fontTools' gvar handling on this font.
"""

import sys
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

# The Google Fonts OFL master. Variable on wdth and wght.
UPSTREAM = "https://raw.githubusercontent.com/google/fonts/main/ofl/archivo/Archivo%5Bwdth,wght%5D.ttf"

OUT = Path("public/fonts/archivo-latin-variable.woff2")

# The latin subset Google Fonts ships, which is what this file has always been,
# plus the one glyph the control vocabulary needs. Listed as ranges to keep the
# relationship to the unicode-range in tokens.css legible -- the two must agree.
RANGES = [
    (0x0000, 0x00FF), (0x0131, 0x0131), (0x0152, 0x0153),
    (0x02BB, 0x02BC), (0x02C6, 0x02C6), (0x02DA, 0x02DA), (0x02DC, 0x02DC),
    (0x0304, 0x0304), (0x0308, 0x0308), (0x0329, 0x0329),
    (0x2000, 0x206F), (0x20AC, 0x20AC), (0x2122, 0x2122),
    (0x2191, 0x2191), (0x2192, 0x2192), (0x2193, 0x2193),
    (0x2212, 0x2212), (0x2215, 0x2215), (0xFEFF, 0xFEFF), (0xFFFD, 0xFFFD),
]

# hhea/head values the fallback metrics in tokens.css were derived from.
EXPECTED_METRICS = {"upem": 1000, "ascent": 878, "descent": -210, "lineGap": 0}


def main() -> int:
    if '--archive' in sys.argv:
        # A delivery subset of the committed face, not a different typeface.
        # The archive's JSON-owned record vocabulary is ASCII. The full Latin
        # face remains available as a same-family fallback for future glyphs.
        font = TTFont(OUT)
        options = subset.Options()
        options.hinting = False
        subsetter = subset.Subsetter(options=options)
        subsetter.populate(unicodes=[*range(0x20, 0x7F), 0x2192])
        subsetter.subset(font)
        font = instantiateVariableFont(font, {'wght': (400, 700)}, inplace=True)
        font.flavor = 'woff2'
        archive_out = Path('public/fonts/archivo-archive.woff2')
        font.save(archive_out)
        print(f'wrote {archive_out}: {archive_out.stat().st_size} bytes')
        return 0

    codepoints = sorted({cp for lo, hi in RANGES for cp in range(lo, hi + 1)})

    print(f"fetching {UPSTREAM}")
    with urllib.request.urlopen(UPSTREAM) as response:
        master = response.read()
    tmp = Path("archivo-master.ttf")
    tmp.write_bytes(master)

    try:
        font = TTFont(tmp)

        available = set()
        for table in font["cmap"].tables:
            available |= set(table.cmap.keys())
        if 0x2192 not in available:
            print("upstream master has no U+2192; aborting", file=sys.stderr)
            return 1

        options = subset.Options()
        options.layout_features = [
            "kern", "liga", "clig", "calt", "ccmp", "locl", "mark", "mkmk", "rlig",
        ]
        options.name_IDs = [1, 2, 3, 4, 5, 6]
        options.hinting = False
        options.drop_tables += ["DSIG"]

        subsetter = subset.Subsetter(options=options)
        subsetter.populate(unicodes=codepoints)
        subsetter.subset(font)

        # Pin width to normal. The site never varies it, and carrying the axis
        # nearly triples the file.
        font = instantiateVariableFont(font, {"wdth": 100}, inplace=True, updateFontNames=False)

        head, hhea = font["head"], font["hhea"]
        actual = {
            "upem": head.unitsPerEm,
            "ascent": hhea.ascent,
            "descent": hhea.descent,
            "lineGap": hhea.lineGap,
        }
        if actual != EXPECTED_METRICS:
            print(
                f"font metrics changed: {actual} != {EXPECTED_METRICS}.\n"
                "The size-adjust/ascent-override/descent-override values in "
                "src/styles/tokens.css were computed from the expected numbers and are now "
                "wrong. Recompute them before shipping this file.",
                file=sys.stderr,
            )
            return 1

        font.flavor = "woff2"
        OUT.parent.mkdir(parents=True, exist_ok=True)
        font.save(OUT)
    finally:
        tmp.unlink(missing_ok=True)

    check = TTFont(OUT)
    shipped = set()
    for table in check["cmap"].tables:
        shipped |= set(table.cmap.keys())
    axes = [(a.axisTag, a.minValue, a.maxValue) for a in check["fvar"].axes]

    print(f"wrote {OUT}: {OUT.stat().st_size} bytes, {len(shipped)} codepoints, axes {axes}")
    print(f"U+2192 present: {0x2192 in shipped}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
