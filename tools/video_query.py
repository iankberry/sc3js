"""Find the game's Query window in a recorded play-through.
usage: python3 tools/video_query.py known.mp4@617 part-05.mp4 [more parts]      (needs ffmpeg and numpy)

The first argument names a clip and a second in it at which a Query window is open; the word "Query" in that window's title
bar is cut out of it and looked for in two frames a second of every clip that follows.  The window always opens at the same
place in the longplay (its top left corner at 836,178 of 1920 x 1080), so the title is cut from there; change AT for another
recording.  Prints, for each clip, the stretches of time with a window open.  The longplay's 26 parts hold 168 of them
(docs/ui/QUERY-WINDOW-NOTES.md), each open for a second or two, which is why this goes by half seconds and not by keyframes."""
import os, subprocess, sys
import numpy as np
AT = (836, 179, 54, 20)                    # the word "Query" in the title bar: x, y, width, height
X0, Y0, W, H = 400, 0, 600, 420            # the part of the picture searched for it
def gray(args, w, h):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error'] + args + ['-f', 'rawvideo', '-pix_fmt', 'gray', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w)
known, second = sys.argv[1].rsplit('@', 1)
T = gray(['-ss', second, '-i', known, '-frames:v', '1', '-vf', 'crop=%d:%d:%d:%d' % (AT[2], AT[3], AT[0], AT[1])], AT[2], AT[3])[0].astype(np.float32)
T = T - T.mean(); tn = np.sqrt((T * T).sum()); th, tw = T.shape
FT = np.conj(np.fft.rfft2(T, (H, W)))
def score(F):                              # the best match of the title in one frame: how good (1 is exact), and where
    num = np.fft.irfft2(np.fft.rfft2(F) * FT, (H, W))[:H - th + 1, :W - tw + 1]
    c = np.cumsum(np.cumsum(np.pad(F, ((1, 0), (1, 0))), 0), 1); c2 = np.cumsum(np.cumsum(np.pad(F * F, ((1, 0), (1, 0))), 0), 1)
    box = lambda c: c[th:, tw:] - c[:-th, tw:] - c[th:, :-tw] + c[:-th, :-tw]
    s, s2 = box(c), box(c2); var = s2 - s * s / (th * tw)
    ncc = np.where(var > th * tw * 200.0, num / (np.sqrt(np.maximum(var, 1.0)) * tn), 0)      # flat patches match anything: left out
    i = np.argmax(ncc); return ncc.flat[i], i % ncc.shape[1] + X0, i // ncc.shape[1] + Y0
for path in sys.argv[2:]:
    frames = gray(['-i', path, '-vf', 'fps=2,crop=%d:%d:%d:%d' % (W, H, X0, Y0)], W, H); hits = []
    for i, F in enumerate(frames):
        s, x, y = score(F.astype(np.float32))
        if s > 0.75: hits.append((i / 2, s, x, y))
    runs = []
    for h in hits:
        if runs and h[0] - runs[-1][-1][0] < 3 and abs(h[2] - runs[-1][-1][2]) < 3 and abs(h[3] - runs[-1][-1][3]) < 3: runs[-1].append(h)
        else: runs.append([h])
    print(os.path.basename(path), len(frames), 'frames,', len(runs), 'windows')
    for r in runs: print('  %.1f-%.1f s  x=%d y=%d  score %.2f' % (r[0][0], r[-1][0], r[0][2], r[0][3], max(h[1] for h in r)))
