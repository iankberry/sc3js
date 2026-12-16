"""Times what moves along the roads of a recorded play-through while the view stands still: cars and people.
usage: python3 tools/video_speed.py video.mp4 start seconds tilewidth [file to keep what was found, to run again quickly]

Written to measure how fast the game's cars drive and its people walk (docs/video/longplay-01/part-05.md, "Part 5, cars and people frame
by frame"). The stretch must be one in which the city view does not scroll: if it does, this says so and stops. The
still picture behind the traffic is the median of two frames a second; on every frame, whatever differs from it is
gathered into blobs; blobs are joined from frame to frame into tracks; each track is cut into seconds, and each
second in which the thing held a straight line gives one speed. Seconds are sorted by heading: along a road that
follows the tiles' sides, along a diagonal that runs across the screen, along a diagonal that runs up the screen.
Patches that keep changing (smoke, a building's moving parts, a road too full to see the ground) are left out.

tilewidth is the width of a tile on screen: 64 at zoom 4/5, 32 at 3/5, 128 at 5/5. Measure it on a road that follows
the tiles' sides: straight down the screen the road is half a tile's width thick (32 pixels at zoom 4/5). Speeds in
tiles assume level ground; on a slope they come out wrong, which is why the speed in pixels across the screen (which
height does not change) is printed too.

Needs ffmpeg and numpy, and assumes a 1920 x 1080 recording at 60 frames a second with the city view at x 0 to 1824,
y 0 to 1016. A stretch of 20 seconds takes a minute and a half."""
import os, subprocess, sys
import numpy as np

W, H, FPS, THR = 1824, 1016, 60.0, 28


def frames(video, start, secs, fps=None):
    vf = 'crop=%d:%d:0:0' % (W, H) + (',fps=%s' % fps if fps else '')
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(secs), '-i', video, '-vf', vf, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    while True:
        b = p.stdout.read(W * H * 3)
        if len(b) < W * H * 3: break
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3)


def detect(video, start, secs):
    """Every blob on every frame: frame, x, y of its middle, and its size in pixels."""
    samples = np.stack(list(frames(video, start, secs, 2)))
    bg = np.median(samples, axis=0).astype(np.uint8)
    d = np.abs(samples.astype(np.int16) - bg).max(axis=3)
    moved = max(d[0].mean(), d[-1].mean())
    if moved > 12: sys.exit('the view scrolls in this stretch (its first or last frame is %.0f away from the middle one)' % moved)
    busy = (d > THR).mean(axis=0) > 0.25; wide = busy.copy()
    for s in range(1, 4): wide[s:] |= busy[:-s]; wide[:-s] |= busy[s:]; wide[:, s:] |= busy[:, :-s]; wide[:, :-s] |= busy[:, s:]
    del samples, d
    bgi = bg.astype(np.int16); rows = []
    for fi, f in enumerate(frames(video, start, secs)):
        ys, xs = np.nonzero((np.abs(f.astype(np.int16) - bgi).max(axis=2) > THR) & ~wide)
        if len(ys) > 60000: continue                       # a flash of the whole picture
        pts = set(zip(ys.tolist(), xs.tolist()))
        while pts:
            p = pts.pop(); stack = [p]; sy = sx = n = 0
            while stack:
                y, x = stack.pop(); sy += y; sx += x; n += 1
                for dy in (-2, -1, 0, 1, 2):
                    for dx in (-2, -1, 0, 1, 2):
                        q = (y + dy, x + dx)
                        if q in pts: pts.remove(q); stack.append(q)
            if 3 <= n <= 1500: rows.append((fi, sx / n, sy / n, n))
    return np.array(rows, np.float32)


def tracks(d, tw):
    """Blobs joined from frame to frame: each track an array of frame, x, y, size."""
    reach = 3.0 * tw / 64 + 1; by = {}
    for r in d: by.setdefault(int(r[0]), []).append(r)
    live = []; done = []
    for fi in range(int(d[:, 0].max()) + 1):
        blobs = by.get(fi, []); used = set()
        for t in live:
            lf, lx, ly = t[-1][0], t[-1][1], t[-1][2]; px, py = lx, ly
            if len(t) > 10: k = (fi - lf) / (lf - t[-10][0]); px += (lx - t[-10][1]) * k; py += (ly - t[-10][2]) * k      # where it should be by now
            best = None; bd = reach
            for i, b in enumerate(blobs):
                if i in used: continue
                dd = max(abs(b[1] - px), abs(b[2] - py))
                if dd < bd and 0.4 < b[3] / t[-1][3] < 2.5: bd = dd; best = i
            if best is not None: used.add(best); b = blobs[best]; t.append((fi, b[1], b[2], b[3]))
        keep = []
        for t in live: (done if fi - t[-1][0] > 6 else keep).append(t)
        live = keep
        for i, b in enumerate(blobs):
            if i not in used: live.append([(fi, b[1], b[2], b[3])])
    return [np.array(t) for t in done + live if t[-1][0] - t[0][0] >= 90]


def seconds(t, tw):
    """One row for each second of a track in which it held a straight line: heading, pixels a second across the screen,
    pixels a second along its line, tiles a second."""
    f, x, y = t[:, 0], t[:, 1], t[:, 2]; out = []
    for f0 in np.arange(f[0], f[-1] - 59, 30):
        m = (f >= f0) & (f < f0 + 60)
        if m.sum() < 45: continue
        px = np.polyfit(f[m], x[m], 1); py = np.polyfit(f[m], y[m], 1)
        if max((x[m] - np.polyval(px, f[m])).std(), (y[m] - np.polyval(py, f[m])).std()) > 0.9: continue      # turning, or two things taken for one
        vx, vy = px[0] * FPS, py[0] * FPS; du = (vy * 4 - vx * 2) / tw / 2; dv = (vy * 4 + vx * 2) / tw / 2; big = max(abs(du), abs(dv)); small = min(abs(du), abs(dv))
        if big * tw < 3: continue                          # standing
        if small < 0.18 * big: way = 'side'
        elif big - small < 0.18 * big: way = 'across' if du * dv < 0 else 'up'
        else: continue
        out.append((way, abs(vx), float(np.hypot(vx, vy)), float(np.hypot(du, dv))))
    return out


def main():
    video, start, secs, tw = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]); keep = sys.argv[5] if len(sys.argv) > 5 else None
    if keep and os.path.exists(keep): d = np.load(keep)
    else:
        d = detect(video, start, secs)
        if keep: np.save(keep, d)
    ts = tracks(d, tw); rows = []
    for t in ts:
        s = seconds(t, tw)
        if len(s) < 2: continue
        tiles = np.median([r[3] for r in s]); rows.append((tiles, np.median(t[:, 3]), t, s))
    # cars and people part cleanly by speed: nothing in the game moves at between a fifth and a third of a tile a second
    for name, lo, hi in (('cars', 0.33, 1.2), ('people', 0.04, 0.2), ('faster than a car', 1.2, 99), ('between people and cars', 0.2, 0.33)):
        mine = [r for r in rows if lo <= r[0] < hi]
        print('%s: %d tracked' % (name, len(mine)))
        for way, text in (('side', "along the tiles' sides"), ('across', 'diagonal, across the screen'), ('up', 'diagonal, up the screen')):
            s = np.array([(r[1], r[2], r[3]) for m in mine for r in m[3] if r[0] == way])
            if not len(s): continue
            q = lambda c: tuple(np.percentile(s[:, c], (10, 50, 90)))
            print('  %-28s %4d seconds   tiles a second %.3f %.3f %.3f   pixels a second along its line %.1f %.1f %.1f   across the screen %.1f %.1f %.1f' % ((text, len(s)) + q(2) + q(1) + q(0)))
        if mine and name != 'people' and name != 'cars':
            for m in mine[:8]: print('    size %.0f, from (%.0f, %.0f) to (%.0f, %.0f) in %.1f s' % (m[1], m[2][0, 1], m[2][0, 2], m[2][-1, 1], m[2][-1, 2], (m[2][-1, 0] - m[2][0, 0]) / FPS))
    for name, lo, hi, step in (('cars', 0.33, 1.2, 0.02), ('people', 0.04, 0.2, 0.01)):
        own = [np.median([s[3] for s in r[3] if s[0] == 'side']) for r in rows if lo <= r[0] < hi and sum(s[0] == 'side' for s in r[3]) >= 3]
        if not own: continue
        print("%s, each one's own speed along the tiles' sides (those followed for three seconds or more): %d, middle %.3f, nine in ten between %.3f and %.3f" % ((name, len(own), np.median(own)) + tuple(np.percentile(own, (5, 95)))))
        h, e = np.histogram(own, bins=np.arange(lo, hi + step, step))
        for c, v in zip(h, e):
            if c: print('  %.2f %s' % (v, '#' * int(np.ceil(c * 60 / h.max()))), c)


main()
