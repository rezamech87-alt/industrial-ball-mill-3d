# Industrial Ball Mill 3D Simulator

An interactive 3D simulator of a heavy cement ball mill, with special focus on the girth gear and pinion drive. It runs in the browser, in English and German.

**Open it online:** https://rezamech87-alt.github.io/industrial-ball-mill-3d/

**Educational simulator. Not for equipment selection, safety design or real mill operation.**

## What it shows

- Complete machine: shell, heads, bearings, liners, diaphragms, ball charge, split girth gear, pinion, spray lubrication, two-stage gearbox, couplings, motor, auxiliary drive, bucket elevator, separator, filter and fan
- 4 mill types, 4 drive types, 2 motor types, 2 bearing types. Impossible combinations are blocked and explained
- 17 camera and inspection views, transparent view with a slider for the machine and for each part, video recording with an optional 360° tour
- *Slow shafts*: gears, couplings and fans in slow motion with their real speeds shown, orange marks show which parts turn together
- One simulation for everything: ball motion, torque, material circuit, temperatures, alarms and faults come from the same state
- 12 calculators, a configurator, 24 faults, condition monitoring, 26 lessons with quiz, a glossary, and a comparison with a vertical roller mill
- JSON export and import for connection with other simulators

## Open it on a Mac

You need [Node.js](https://nodejs.org) (version 22 or newer) once. Then, in the Terminal, inside the project folder:

```bash
npm install
```

```bash
npm run dev
```

Open the address that appears, normally `http://localhost:5173`. Stop with `Ctrl + C`.

## Tests

```bash
npm test
```

```bash
npm run build
```

```bash
npm run e2e
```

`npm test` checks formulas, motion, interlocks, balance, texts and files. `npm run e2e` opens the finished app in a real browser (run `npx playwright install chromium` once before).

## Update the online version

In the *Actions* tab choose **Publish on GitHub Pages**, then *Run workflow*. It tests, builds and publishes the newest code in a few minutes.

## Documents

| File | Content |
| --- | --- |
| [USER_GUIDE.md](USER_GUIDE.md) | How to use the app |
| [ENGINEERING.md](ENGINEERING.md) | Formulas and reference values |
| [SIMULATION_ASSUMPTIONS.md](SIMULATION_ASSUMPTIONS.md) | Simplifications and illustrative values |
| [SOURCES.md](SOURCES.md) | Public sources, and what is verified |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the program is built |
| [PROGRESS.md](PROGRESS.md) | Steps and test results |
