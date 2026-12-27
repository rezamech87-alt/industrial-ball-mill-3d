# Simulation assumptions

Everything here is a simplification or an illustrative value. None of it is data of a real machine.

## Motion

- The ball motion is an educational model, not a full discrete element (DEM) simulation. Balls do not collide with each other.
- Balls are drawn larger and fewer than in reality. In chamber 2 only the outer layers are drawn, with a body of powder below. The factor is shown on the screen.
- Slip of the motor is neglected: 990 rpm at 50 Hz.
- The oil film is drawn about 100 times thicker.
- Above 86 % of critical speed the power falls off gradually. The shape of this curve is assumed.

## Power and friction

- 0.2846, 1.073 and 20.17 are the constants given in the project specification. They are empirical and could not be checked against a primary source.
- With the main drive on, normal bearing losses are part of the efficiencies. Extra friction is added only when the oil film is missing.
- Worn liners reduce power by up to 9 %, an overfilled mill by up to 38 %. Both are illustrative.

## Material and heat

- Correction factors: 1.30 dry closed circuit, 1.56 dry open circuit (1.3 × 1.2), 1.0 wet.
- Two size classes: coarse and fine. Grinding depends on power and on the coarse material present.
- Cooling by water: 800 kW in type A, 1,200 kW in type B, because less material passes in open circuit and each tonne takes more heat.
- Temperatures change 10 times faster than in a real mill, so that they can be seen in a lesson.
- Wet mills are shown in open circuit. The hydrocyclone is not modelled.
- Power of separator, fans and elevator is estimated.

## Drives

- Efficiencies, gearbox modules, inertia and starting curves are illustrative. The liquid starter gives about 1.6 times rated torque and current.
- Central drive: two planetary stages 17/61/139 and 19/50/119, ratio 66.65.
- The gearless drive runs at 74 % of critical speed.
- *Fit to mill size* scales the proportions of the reference mill. No strength is calculated.

## Turning parts on the screen

- All parts of one shaft share one angle. A screen shows single pictures, so fast teeth, holes and blades with different spacing would seem to turn at different speeds (as wheels in old films). Shafts that are too fast for the screen are therefore drawn blurred.
- *Slow shafts* draws mill, balls, gears and shafts 40 times slower (80 times or more on slow computers). All ratios stay correct and nothing is blurred. The process and all numbers run on at normal speed. It switches on by itself in the views Drive station, Gear mesh and Torque flow.
- During a start in slow motion the charge tilts at real speed, so it moves ahead of the shell in the picture.
- Orange marks on coupling, fan and gears are a viewing aid, not a real part.
- With time speed 5x or more only the process becomes faster. The machine is not drawn faster than its real speed.
- Bearing cages turn at 0.42 of the shaft speed. Separator 160 rpm and fan 720 rpm are illustrative values.

## Faults, alarms, monitoring

- Fault effects, alarm limits, health figures and all vibration signals are fictional and normalised.
- The start and stop logic is teaching logic, not a real plant sequence. The app gives no maintenance procedure.

## Comparison with a vertical roller mill

- Same product and fineness. Illustrative factors: grinding energy 0.52 of the ball mill, fan 7.5, separator 0.5, other 0.4 kWh/t.
