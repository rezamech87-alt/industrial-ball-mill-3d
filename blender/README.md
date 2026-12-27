# The ball mill in Blender

A film and a Blender file of the same machine as in the web simulator. The balls are calculated with Blender's rigid body physics: every ball collides with the liners and with the other balls.

**Educational simulation. Not for equipment selection, safety design or real mill operation.**

## Open the Blender file

1. Install Blender 5.3 or newer (free, blender.org).
2. Keep `ball_mill.blend`, `c1.pc2` and `c2.pc2` in one folder. The `.pc2` files hold the ball positions.
3. Open `ball_mill.blend`, choose *Material Preview* at the top right and press the space bar.

## Make everything again

Needs Node.js, Python 3.13, ffmpeg and about 1 GB for `pip install bpy==5.3.1 pillow`. Run in the project folder:

```bash
node blender/export_machine.mjs blender/work
python blender/physics.py blender/work/machine.json blender/work/c1.npz --seconds 17.4
python blender/physics.py blender/work/machine.json blender/work/c2.npz --chamber 2 --width 0.25 --seconds 17.4
python blender/physics.py blender/work/machine.json blender/work/slow.npz --speed 0.5 --seconds 14.8
python blender/physics.py blender/work/machine.json blender/work/fast.npz --speed 1.5 --seconds 14.8
python blender/scene.py blender/work cutaway --blend blender/output/ball_mill.blend
python blender/scene.py blender/work cutaway --out blender/work/frames
```

Repeat the last line for `inside`, `speeds`, `gears` and `outside`. `blender/film.py` then adds the captions and joins the shots.

## What is calculated

| Case | Speed | Balls | Power on the charge |
|---|---|---|---|
| Chamber 1 | 14.9 rpm, 74 % of critical | 5,746 (60 to 90 mm) in a 0.5 m slice | 241 kW per metre |
| Chamber 2 | 14.9 rpm, 74 % | 5,429 (60 mm) in a 0.25 m slice | 193 kW per metre |
| Chamber 1, slow | 10.1 rpm, 50 % | 5,746 | 140 kW per metre |
| Chamber 1, too fast | 23.2 rpm, 115 % | 5,746 | 388 kW per metre |
| Chamber 1, much too fast | 30.2 rpm, 150 % | 5,746 | falls to about 45 kW per metre |

The power formula of the web simulator gives 284 kW per metre at normal speed. The physics gives 15 % less in chamber 1. For the whole mill it gives about 2,800 kW instead of 3,828 kW, 27 % less. Cement powder is not included, and the friction values are assumed.

At 115 % the charge does not stick to the wall. The inner balls slip and hold the outer ones back. The formula for the critical speed is only valid for one ball that does not slip.

## Simplifications

- Only a short slice is calculated, with frictionless end walls. It is repeated along the mill, each copy at a different moment.
- Chamber 1 has the real ball sizes. In chamber 2 the balls are 60 mm instead of 20 to 50 mm: real sizes would need far more balls.
- No cement powder, no air, no wear. Assumed values: friction 0.5, restitution 0.3.
- The gears in the film run in 10 times slow motion. All other shots run in real time.
