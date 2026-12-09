"""Sample the window's field colour at fixed points of a Portal screenshot.

Usage: python -I field.py shot.png [shot2.png ...]
Points avoid rows, text and controls (picked from the 1440x900 layout): the global rail's empty
middle, the sidebar's empty lower area, the stage above and beside the composer, the tab band.
"""
import sys

from PIL import Image

POINTS = {
    'rail (empty)': (100, 600),
    'sidebar (empty)': (370, 700),
    'tab band': (1100, 20),
    'stage top': (1300, 120),
    'stage mid': (1380, 500),
    'beside composer L': (600, 820),
    'beside composer R': (1380, 820),
    'below composer': (990, 880),
}

for path in sys.argv[1:]:
    im = Image.open(path).convert('RGB')
    values = {k: im.getpixel(xy) for k, xy in POINTS.items()}
    distinct = sorted(set(values.values()))
    print(f'{path}: {len(distinct)} distinct field colour(s) {distinct}')
    for k, v in values.items():
        print(f'   {k:20s} {v}')
