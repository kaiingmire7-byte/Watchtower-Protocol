#!/usr/bin/env python3
"""Generate per-chapter 2x2 composite grids for Watchtower Protocol.

Composites four existing chapter images into one 1024x1024 PNG with comic-style
gutters, so every cold open gets its own art instead of sharing a grid.

Usage:
    python3 tools/build_composites.py            # regenerate all grids
    python3 tools/build_composites.py 4 5 6      # regenerate only selected chapters
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "art")
PANEL = 496          # pixels per panel
GUTTER = 16          # gap between panels
SIZE = PANEL * 2 + GUTTER  # 1024

def panel_image(n):
    # Wrap around so every chapter gets four panels.
    idx = ((n - 1) % 33) + 1
    path = os.path.join(ART, f"ch{idx:02d}.jpg")
    if not os.path.exists(path):
        raise FileNotFoundError(path)
    im = Image.open(path).convert("RGB")
    return im.resize((PANEL, PANEL))

def build(n):
    canvas = Image.new("RGB", (SIZE, SIZE), (0, 0, 0))
    panels = [panel_image(n), panel_image(n + 1), panel_image(n + 2), panel_image(n + 3)]
    positions = [(0, 0), (PANEL + GUTTER, 0), (0, PANEL + GUTTER), (PANEL + GUTTER, PANEL + GUTTER)]
    for im, pos in zip(panels, positions):
        canvas.paste(im, pos)
    out = os.path.join(ART, f"grid_ch{n:02d}.png")
    canvas.save(out, "PNG", optimize=True)
    return out

def main():
    if len(sys.argv) > 1:
        targets = [int(x) for x in sys.argv[1:]]
    else:
        targets = list(range(1, 34))
    for n in targets:
        print("built", build(n))

if __name__ == "__main__":
    main()
