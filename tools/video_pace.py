"""Finds what changes picture a few times a second while the view of a recorded play-through stands still, and times it.
usage: python3 tools/video_pace.py video.mp4 start seconds [shortest still stretch, in frames]

Written to measure the game's smoke (docs/video/longplay-01/part-05.md, "Part 5, smoke frame by frame"). The video is cut into stretches in
which the city view does not scroll. In each, every 8 x 8 block of the view is watched for the frames on which it
changes; blocks that change every 12 to 18 frames, or twice that, and are still in between are kept and joined into
patches. For each patch it prints where it is and, for every run of changes, how many pictures went by and how many
video frames each stayed. A gap of more than two and a half pictures ends a run: the smoke was resting.

Unlike the other tools this needs ffmpeg and numpy, and it assumes a 1920 x 1080 recording at 60 frames a second with
the city view at x 0 to 1824, y 0 to 1016. Cars are not picked up: they move on every frame the game draws."""
import subprocess, sys
import numpy as np

W, H, B = 1824, 1016, 8
BW, BH = W // B, H // B


def spikes(s, thr):
    """The frames on which a series jumps: one for each cluster of neighbouring frames over the threshold."""
    out = []
    for i in np.nonzero(s > thr)[0]:
        if out and i - out[-1][1] <= 2:
            if s[i] > out[-1][2]: out[-1][0] = i; out[-1][2] = s[i]
            out[-1][1] = i
        else: out.append([i, i, s[i]])
    return [o[0] for o in out]


def analyse(series, start, f0, shortest):
    T = len(series)
    if T < shortest: return
    a = np.stack(series)                                   # frames x block rows x block columns
    cand = np.zeros((BH, BW), bool); act = (a > 2.0).sum(axis=0)
    for y, x in zip(*np.nonzero((act >= 6) & (act < T // 6))):
        sp = spikes(a[:, y, x], 2.0)
        if len(sp) < 6: continue
        g = np.diff(sp); ok = ((g >= 12) & (g <= 18)) | ((g >= 25) & (g <= 35))
        if ok.mean() >= 0.75 and 12 <= np.median(g) <= 18: cand[y, x] = True
    seen = np.zeros_like(cand); found = []
    for y, x in zip(*np.nonzero(cand)):
        if seen[y, x]: continue
        stack = [(y, x)]; seen[y, x] = True; comp = []
        while stack:
            cy, cx = stack.pop(); comp.append((cy, cx))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < BH and 0 <= nx < BW and cand[ny, nx] and not seen[ny, nx]: seen[ny, nx] = True; stack.append((ny, nx))
        if len(comp) < 3: continue
        ys = [c[0] for c in comp]; xs = [c[1] for c in comp]
        s = a[:, ys, xs].mean(axis=1); sp = spikes(s, max(1.0, 0.3 * np.percentile(s, 97)))
        if len(sp) < 5: continue
        g = np.diff(sp); near = g[(g >= 10) & (g <= 20)]
        if not len(near): continue
        med = np.median(near); runs = []; r0 = 0
        for i, gap in enumerate(g):
            if gap > 2.6 * med: runs.append((r0, i)); r0 = i + 1
        runs.append((r0, len(sp) - 1)); desc = []
        for r0, r1 in runs:
            steps = sum(int(round(gap / med)) for gap in g[r0:r1])
            if steps: desc.append('frames %d-%d: %d steps, %.2f frames a picture' % (sp[r0], sp[r1], steps, (sp[r1] - sp[r0]) / steps))
            else: desc.append('lone change at %d' % sp[r0])
        found.append((min(xs) * B, min(ys) * B, (max(xs) + 1) * B, (max(ys) + 1) * B, len(comp), desc))
    print('STILL %.2f to %.2f (%d frames): %d patches' % (start + f0 / 60, start + (f0 + T) / 60, T, len(found)))
    for f in sorted(found): print('  x %d-%d y %d-%d (%d blocks): %s' % (f[0], f[2], f[1], f[3], f[4], '; '.join(f[5])))


def main():
    src, start, dur = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]); shortest = int(sys.argv[4]) if len(sys.argv) > 4 else 240
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(dur), '-i', src, '-vf', 'crop=%d:%d:0:0' % (W, H), '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE, bufsize=W * H * 4)
    prev = None; series = []; f0 = 0; n = 0
    while True:
        buf = p.stdout.read(W * H)
        if len(buf) < W * H: break
        fr = np.frombuffer(buf, np.uint8).reshape(BH, B, BW, B).astype(np.int16)
        if prev is not None:
            d = np.abs(fr - prev).mean(axis=(1, 3)).astype(np.float32)
            if d.mean() > 6 or len(series) >= 1800:        # the view scrolled (or the stretch is long enough to work on)
                analyse(series, start, f0, shortest); series = []; f0 = n
            else:
                if (d > 2.0).mean() > 0.04: d = np.zeros_like(d)      # a pulse over the whole picture (a key frame), not movement
                series.append(d)
        prev = fr; n += 1
    analyse(series, start, f0, shortest)


if __name__ == '__main__': main()
