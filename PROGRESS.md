# Progress

| Step | Content | Status |
| --- | --- | --- |
| 1 | Project setup, structure, full 3D machine with correct motion | done |
| 2 | Ball charge, material circuit, calculators, numerical tests | done |
| 3 | Girth gear, pinion, spray lubrication, gearbox, couplings, motor, auxiliary drive | done |
| 4 | Liners, diaphragms, bearings, transparent view, inspection modes, video | done |
| 5 | All mill, drive and support types, configurator | done |
| 6 | Operating states, interlocks, faults, HMI, condition monitoring | done |
| 7 | Lessons, quizzes, English and German | done |
| 8 | Full testing, visual browser check, optimisation, documentation | done |

## Tests

- 213 tests of formulas, motion, engine, texts and files: passed
- 12 tests in a real browser (Chromium): passed

## Measured performance

Measured in a test computer **without a graphics chip**, at 1280 × 720. The picture rate there says nothing about a Mac with Apple Silicon, which was not available for testing.

| Quality | Draw calls | Triangles | Pictures per second (processor only) |
| --- | --- | --- | --- |
| Low | 207 | 0.75 million | 4.8 |
| Medium | 217 | 1.17 million | 2.8 |
| High | 406 | 2.16 million | 2.3 |

- Simulation: 0.014 ms per picture at 1×, 0.36 ms at 60×
- Memory: the number of geometries returns to the same value after each rebuild

## Correction: speed of turning parts

Coupling and fan of the motor seemed to turn at different speeds. In the model both had the same angle; the screen caused the wrong picture (990 rpm is 99 degrees between two pictures at 60 per second: a coupling with 10 pins seems to run backwards at 90 rpm, a fan with 9 blades forwards at 190 rpm). Corrected with slow motion, motion blur and marks, see SIMULATION_ASSUMPTIONS.md. `tests/display.test.ts` checks every shaft of the geared and central drives at 12 to 144 pictures per second.

## Known limits

See [SIMULATION_ASSUMPTIONS.md](SIMULATION_ASSUMPTIONS.md). Not tested: Safari, Firefox, and a real Mac graphics chip.
