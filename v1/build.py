#!/usr/bin/env python3
"""Inline the app into one shareable page. The multi-file version is the source
of truth; this only concatenates it. Run after any edit you want to share."""
import re, pathlib

html = pathlib.Path('index.html').read_text()
body = html[html.index('<body>') + len('<body>'):html.index('</body>')]
head = html[html.index('<head>'):html.index('</head>')]
fonts = '\n'.join(l for l in head.splitlines()
                  if 'fonts.googleapis' in l or 'fonts.gstatic' in l)
title = re.search(r'<title>.*?</title>', head).group(0)
body = re.sub(r'\s*<script src="[^"]+"></script>', '', body)

css = pathlib.Path('style.css').read_text()
SRC = ('geom.js', 'levels.js', 'scene.js', 'themes.js', 'skills.js', 'map.js', 'game.js')
js = '\n'.join(pathlib.Path(f).read_text() for f in SRC)

def esc(text, form):
    """Make the output pure ASCII. A single inlined page has no <head> of its
    own to declare an encoding in, and cannot rely on a server sending one -
    without this the stars, ticks and degree signs arrive as mojibake."""
    out = []
    for ch in text:
        if ord(ch) < 128:
            out.append(ch)
        else:
            assert ord(ch) <= 0xFFFF, 'astral char needs a surrogate pair: ' + ch
            out.append(form % ord(ch))
    return ''.join(out)

out = pathlib.Path('dist/linkages.html')
out.parent.mkdir(exist_ok=True)
out.write_text('<meta charset="utf-8">\n%s\n%s\n<style>\n%s</style>\n%s\n<script>\n%s\n</script>\n'
               % (title, fonts, esc(css, '\\%04x '), esc(body, '&#x%04x;'), esc(js, '\\u%04x')))
print('wrote %s (%d bytes)' % (out, out.stat().st_size))

# the concatenation is only correct if nothing got dropped on the way
src = out.read_text()
for must in ('<header id="hud"', 'var Geom', 'var Levels', 'var Scene', 'var Themes',
             'var Skills', 'var GameMap', 'localStorage', '</header>', 'id="picker"',
             'id="mapscreen"', 'id="skillshelf"', 'id="lProps"'):
    assert must in src, 'build dropped: ' + must
assert '<script src=' not in src, 'external script survived'
src.encode('ascii')          # raises if anything non-ASCII slipped through
print('checks pass, pure ASCII')
