#!/usr/bin/env python3
"""Placeholder sprites for the Stage 0 renderer.

Real painted art arrives in Stage 6; until then these keep the pipeline honest.
The renderer reads its dimensions from the loaded textures, never from
constants, so swapping in the painted versions is a file swap. Sizes and the
nine-slice cap width are recorded in assets/prompts.md - match them.

    python3 tools/make_placeholder_art.py
"""
import math, struct, zlib, pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'art'


def png(path, w, h, px):
    """px(x, y) -> (r, g, b, a), 0-255."""
    raw = bytearray()
    for y in range(h):
        raw.append(0)                      # filter type: none
        for x in range(w):
            raw.extend(px(x, y))
    def chunk(tag, data):
        c = tag + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    body = (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(bytes(raw), 9))
            + chunk(b'IEND', b''))
    path.write_bytes(body)
    print('wrote %s (%d x %d, %d bytes)' % (path.name, w, h, len(body)))


def ramp(stops, t):
    """piecewise-linear through (offset, value) stops"""
    for i in range(len(stops) - 1):
        (o0, v0), (o1, v1) = stops[i], stops[i + 1]
        if t <= o1:
            k = 0 if o1 == o0 else (t - o0) / (o1 - o0)
            return v0 + (v1 - v0) * k
    return stops[-1][1]


# ---- the bar: one rod, drawn white so the renderer can tint it per part ----
# Shading runs ACROSS the bar, which is what makes a flat rect read as a turned
# rod once it rotates with the link. Caps are semicircular; the middle 1px
# column tiles, so a nine-slice stretch of the middle is seamless.
BAR_W, BAR_H, CAP = 192, 48, 24
BAR_LIGHT = [(0.0, 0.50), (0.10, 0.62), (0.30, 0.80), (0.44, 1.00),
             (0.62, 0.94), (0.86, 0.78), (1.0, 0.66)]


def bar_px(x, y):
    r = BAR_H / 2.0
    cx = min(max(x + 0.5, CAP), BAR_W - CAP)
    d = math.hypot((x + 0.5) - cx, (y + 0.5) - r) if (x + 0.5 < CAP or x + 0.5 > BAR_W - CAP) \
        else abs((y + 0.5) - r)
    edge = r - d                                    # px inside the silhouette
    if edge <= 0:
        return (0, 0, 0, 0)
    a = int(255 * min(1.0, edge))                   # 1px of antialiasing
    f = (y + 0.5) / BAR_H
    v = ramp(BAR_LIGHT, f)
    grain = 0.022 * math.sin(x * 0.31) + 0.016 * math.sin(x * 0.11 + 1.7)
    v = max(0.0, min(1.0, v + grain - 0.10 * max(0.0, 1.0 - edge / 3.0)))
    c = int(255 * v)
    return (c, c, c, a)


# ---- the pin: brass, not tinted; the one piece of hardware Stage 0 needs ----
PIN = 48
PIN_BRASS = [(0.0, (255, 243, 205)), (0.40, (224, 180, 94)), (1.0, (141, 99, 32))]


def pin_px(x, y):
    r = PIN / 2.0
    dx, dy = (x + 0.5) - r, (y + 0.5) - r
    d = math.hypot(dx, dy)
    if d >= r:
        return (0, 0, 0, 0)
    a = int(255 * min(1.0, r - d))
    # light arrives from the upper left, as everywhere else in the diorama
    t = min(1.0, math.hypot(dx + r * 0.32, dy + r * 0.40) / (r * 1.45))
    col = [int(ramp([(o, c[i]) for o, c in PIN_BRASS], t)) for i in range(3)]
    spec = max(0.0, 1.0 - math.hypot(dx + r * 0.30, dy + r * 0.34) / (r * 0.34))
    col = [min(255, int(c + 150 * spec * spec)) for c in col]
    return (col[0], col[1], col[2], a)


OUT.mkdir(parents=True, exist_ok=True)
png(OUT / 'bar.png', BAR_W, BAR_H, bar_px)
png(OUT / 'pin.png', PIN, PIN, pin_px)
