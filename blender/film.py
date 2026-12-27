"""Step 4. Puts captions on the rendered frames and joins the shots into one film.
python film.py WORK_FOLDER FRAMES_FOLDER OUT.mp4 FONT_BOLD FONT_REGULAR"""
import sys, os, json, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFont
work, frames, out, fb, fr = sys.argv[1:6]
d = json.load(open(os.path.join(work, 'machine.json'))); c, D = d['config'], d['design']
rpm, nc = D['millRpm'], D['criticalRpm']; pin = rpm * c['girthTeeth'] / c['pinionTeeth']
de = lambda t: t.replace('.', ',')
info = {n: float(np.load(os.path.join(work, n + '.npz'))['rpm']) for n in ('slow', 'c1', 'fast')}
SHOTS = [  # name, first frame, last frame, English, German
    ('outside', 1, 84, 'Cement ball mill, 4.4 m × 13.5 m', 'Zement-Kugelmühle, 4,4 m × 13,5 m'),
    ('cutaway', 1, 156, 'Two chambers, two ball sizes', 'Zwei Kammern, zwei Kugelgrößen'),
    ('inside', 1, 132, f'Chamber 1 at {rpm:.1f} rpm: every ball collides', f'Kammer 1 bei {de(f"{rpm:.1f}")} U/min: jede Kugel stößt an'),
    ('gears', 1, 60, f'Pinion ({pin:.0f} rpm) drives the girth gear, 10× slow motion', f'Ritzel ({pin:.0f} U/min) treibt den Zahnkranz an, 10-fache Zeitlupe'),
    ('speeds', 1, 132, 'The same balls at three speeds', 'Die gleichen Kugeln bei drei Drehzahlen')]
LABEL = [('slow', 'Rolling', 'Kaskade'), ('c1', 'Thrown', 'Katarakt'), ('fast', 'Stuck to the wall', 'Zentrifugieren')]
if len(sys.argv) > 6: SHOTS = [q for q in SHOTS if q[0] in sys.argv[6].split(',')]
first = Image.open(os.path.join(frames, f'{SHOTS[0][0]}_{SHOTS[0][1]:04d}.jpg')); W, H = first.size; k = H / 720
F = lambda f, z: ImageFont.truetype(f, round(z * k)); big, small, tiny = F(fb, 34), F(fr, 24), F(fr, 16)
def overlay(shot, en, dt):
    im = Image.new('RGBA', (W, H)); g = ImageDraw.Draw(im)
    for y in range(int(H * .74), H): g.line([(0, y), (W, y)], fill=(8, 11, 13, int(190 * (y - H * .74) / (H * .26))))
    x = 48 * k
    g.text((x, H - 124 * k), en, font=big, fill='white'); g.text((x, H - 82 * k), dt, font=small, fill=(255, 176, 104))
    g.text((x, H - 40 * k), 'Educational simulation. Not for equipment selection or safety design.   Lehrsimulation. Nicht zur Auslegung.', font=tiny, fill=(205, 212, 216))
    if shot == 'speeds':
        for i, (n, a, b) in enumerate(LABEL):
            cx = W / 2 + (i - 1) * W * .3275
            g.text((cx, 34 * k), f'{info[n]:.1f} rpm', font=big, fill='white', anchor='ma'); g.text((cx, 76 * k), f'{info[n] / nc * 100:.0f} % of critical speed', font=small, fill=(215, 221, 225), anchor='ma')
            g.text((cx, 108 * k), f'{a} / {b}', font=small, fill=(255, 176, 104), anchor='ma')
    return im
ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
FADE, total = 8, 0
for i, (n, a, b, en, dt) in enumerate(SHOTS):
    ov = overlay(n, en, dt); alpha = np.asarray(ov)[..., 3:] / 255; rgb = np.asarray(ov)[..., :3].astype(np.float32)
    for f in range(a, b + 1):
        im = np.asarray(Image.open(os.path.join(frames, f'{n}_{f:04d}.jpg')).convert('RGB')).astype(np.float32)
        im = im * (1 - alpha) + rgb * alpha; q = min(1, (f - a + 1) / FADE, (b - f + 1) / FADE)
        ff.stdin.write((im * q).clip(0, 255).astype(np.uint8).tobytes()); total += 1
ff.stdin.close(); ff.wait(); print(f'{total} frames, {total / 24:.1f} s, {os.path.getsize(out) / 1e6:.1f} MB')
