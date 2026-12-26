# Engineering

All formulas are in `src/engineering` and are tested in `tests/numerical.test.ts`.

## Formulas

| Topic | Formula | Remark |
| --- | --- | --- |
| Critical speed | nc = 42.3 / √D | D in m, rpm |
| Detachment angle | cos α = (n / nc)² | from the vertical; ignores ball size and slip |
| Ball mass | G = π/4 · D² · L · J · ρ | t |
| Filling degree | J = (θ − sin θ) / 2π | |
| Free height | h = D/2 · (1 + cos θ/2) | level charge at standstill |
| Largest ball | d = 20.17 · (F80/K)^0.5 · (ρ · Wi′ / (%nc · √D))^(1/3), Wi′ = 0.907 · Wi | empirical (Bond) |
| Net power | P = 0.2846 · D · (1.073 − J) · G · n | empirical, ball charge only |
| Torque | T = P / ω, arm a = T / (G · g) | |
| Tooth forces | Ft = 2T / d, Fr = Ft · tan 20° | nominal, no strength check |
| Gearbox | i = z2/z1 · z4/z3 | two meshes: input and output turn the same way |
| Bond energy | E = 10 · Wi · (1/√P80 − 1/√F80) | basis is pinion shaft power |
| Output | Q = P_pinion / (E · correction) | |
| Circulation | C = (f − g) / (a − g), η = f / (a · C) | |
| Ventilation | V = π/4 · D² · (1 − J) · v · 3600 | |
| Cooling water | ṁ = Q / r · 3600 | |

## Reference mill (type A, 4.4 m × 13.5 m)

| Value | Result |
| --- | --- |
| Critical speed / mill speed | 20.17 / 14.90 rpm (73.9 %) |
| Detachment angle | 56.9° |
| Net power / motor power | 3,828 / 3,945 kW |
| Mill torque | 2,453 kNm |
| Torque arm of the charge | 0.97 m |
| Girth gear | 265 teeth, module 25, 6,625 mm, face 750 mm |
| Pinion | 24 teeth, 600 mm |
| Tangential / radial force | 740 / 269 kN |
| Gearbox | 20/47 and 25/64, ratio 6.016 |
| Output | 125.3 t/h, circulation about 3 |
| Whole circuit | 34.9 kWh/t |

## How the simulation works

- **Drive:** torque balance on the mill (motor, charge, friction, inertia) with a fixed time step. The charge rises with the shell until it breaks loose, then it cascades. The running tilt follows from the power formula, so animation and calculator always agree.
- **Balls:** each ball runs on a closed loop: with the liner, then rolling or on a throw parabola with the real detachment angle.
- **Material:** two chambers as mixed tanks, two size classes, elevator and return line as true delays. Check: inventory change = in − out. The error is shown in the tests and stays at rounding level.
- **Temperatures:** heat balance for the mill, first-order behaviour for bearings and gears.
- **Vibration:** the signal is built from pinion rotation, girth gear mesh and both gearbox mesh frequencies. It is fictional.
