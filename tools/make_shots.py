"""Regenerate screenshots/: render each scene in shots.json with the judge-check tool (real
renders of game/ in Chromium, failing on any console error or network request), then re-encode
each PNG as a JPEG under the 256 KiB cap. No pixel is edited.

usage: python3 tools/make_shots.py
"""
import json
import os
import subprocess
import sys
import tempfile

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAP = 262144
CANDIDATES = [{'name': 'cover-a.jpg', 'query': '?shot=cover'}, {'name': 'cover-b.jpg', 'query': '?shot=coverb'}]


def main():
    # The sheet from shots.json, then cover candidates kept beside it (not in shots.json).
    scenes = json.load(open(os.path.join(ROOT, 'shots.json'))) + CANDIDATES
    tmp = tempfile.mkdtemp(prefix='lowtide-shots-')
    paths = ['/' + s['query'] for s in scenes]
    cmd = ['node', os.path.expanduser('~/.makefun/judge-check.mjs'), os.path.join(ROOT, 'game'), *paths,
           '--shots', tmp, '--wait', '9000']
    # A stale DISPLAY (a dead X forward) sends Chromium's GPU process there and the game falls back
    # to the top-down view; a shot not drawn in 3D logs a console error, which fails judge-check.
    env = {k: v for k, v in os.environ.items() if k != 'DISPLAY'}
    if subprocess.call(cmd, env=env) != 0:
        sys.exit('judge-check failed (or a shot was not drawn in 3D): screenshots not updated')
    out_dir = os.path.join(ROOT, 'screenshots')
    for old in os.listdir(out_dir):
        os.remove(os.path.join(out_dir, old))
    for i, scene in enumerate(scenes):
        img = Image.open(os.path.join(tmp, f'{i + 1:02d}.png')).convert('RGB')
        dest = os.path.join(out_dir, scene['name'])
        for quality in (92, 88, 84, 80, 75, 70):
            img.save(dest, 'JPEG', quality=quality, optimize=True)
            if os.path.getsize(dest) <= CAP:
                break
        print(f"{scene['name']}: {img.size[0]}x{img.size[1]} {os.path.getsize(dest)} bytes")


if __name__ == '__main__':
    main()
