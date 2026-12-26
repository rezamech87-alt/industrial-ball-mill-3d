# Architecture

One simulation object holds the truth. The 3D view and all panels only read it.

```
src/
  engineering/  pure formulas (charge, power, drive, grinding), input checks
  config/       machine configuration, presets, compatibility rules, design calculation, fit to mill size
  sim/          engine (states, interlocks, torque balance), ball motion, material circuit, faults, signals, kinematics
  scene/        3D geometry (build/), materials, views, ball charge, flows, camera, video
  content/      texts in English and German: parts, faults, sensors, calculators, lessons, glossary
  ui/           panels, charts, sound
  store/        screen settings and actions
  io/           JSON export and import
tests/          formulas, motion, engine, content
e2e/            tests in a real browser
```

## Rules

- **One state:** `Engine` in `src/sim/engine.ts`. Its step is fixed. Faster time means more steps, never longer ones, so 1× and 60× give the same result.
- **Clock:** the 3D scene calls `engine.advance()` in each picture. Panels are refreshed 8 times per second.
- **Geometry follows configuration:** `buildMachine(config)` builds everything new and frees the old memory. Repeated parts (balls, bolts, liners) are drawn as instances.
- **Texts:** every text is a pair `l('English', 'Deutsch')`. A test checks that no translation is missing.
- **Charts, monitoring and the 3D view** are loaded only when needed.

## Connecting other simulators

`exportState(engine)` in `src/io/json.ts` returns format `ball-mill-simulator/1` with `config`, `design`, `materialFlow`, `energy`, `condition` and `state`. `importConfig(text)` checks a file completely before it is used. The folders `engineering`, `config` and `sim` do not depend on React or Three.js and can be used in another project.
