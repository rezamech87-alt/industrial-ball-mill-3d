import { G, inRange, num, positive } from './guard';

/** Speed and ball charge (section 23 of the specification). */
export const J_MIN = 0.05;
export const J_MAX = 0.5;

/** Critical speed in rpm. D = diameter inside the liners in m. */
export const criticalSpeed = (D: number) => 42.3 / Math.sqrt(positive('D', D));
export const relativeSpeed = (rpm: number, D: number) => num('rpm', rpm) / criticalSpeed(D);

/** Angle from the vertical (rad) at which a ball leaves the liner. Ball size and slip are ignored. */
export function detachmentAngle(relSpeed: number): number {
  inRange('relative speed', relSpeed, 0, 10);
  return relSpeed >= 1 ? 0 : Math.acos(relSpeed * relSpeed);
}
export const internalVolume = (D: number, len: number) => (Math.PI / 4) * positive('D', D) ** 2 * positive('L', len);
export const ballCharge = (volume: number, J: number, bulkDensity: number) =>
  positive('volume', volume) * inRange('J', J, J_MIN, J_MAX) * positive('bulk density', bulkDensity);

/** Filling degree from the charge angle theta (rad). */
export const fillingFromAngle = (theta: number) => (theta - Math.sin(theta)) / (2 * Math.PI);

/** Charge angle theta (rad) from the filling degree, solved by bisection. */
export function chargeAngle(J: number): number {
  inRange('J', J, 0, 1);
  let a = 0, b = 2 * Math.PI;
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    if (fillingFromAngle(m) < J) a = m; else b = m;
  }
  return (a + b) / 2;
}
/** Free height above a level charge at standstill (m). */
export const freeHeight = (D: number, theta: number) => (D / 2) * (1 + Math.cos(theta / 2));
/** Filling degree from a measured free height: this is how it is done in the stopped mill. */
export function fillingFromFreeHeight(D: number, h: number): number {
  inRange('free height', h, 0, positive('D', D));
  return fillingFromAngle(2 * Math.acos((2 * h) / D - 1));
}
/** Distance from the mill axis to the centre of gravity of the circular segment (m). */
export function segmentCentroid(D: number, J: number): number {
  const R = D / 2, th = chargeAngle(J);
  const area = J * Math.PI * R * R;
  return area <= 0 ? R : (2 * R * Math.sin(th / 2)) ** 3 / (12 * area);
}

/** Bond top ball size in mm. F80 in µm, density in g/cm³, percentCritical as a percentage. */
export function ballTopSize(p: { F80: number; K: number; density: number; Wi: number; percentCritical: number; D: number }): number {
  const wiShort = positive('Wi', p.Wi) * 0.907;
  return 20.17 * Math.sqrt(positive('F80', p.F80) / positive('K', p.K))
    * Math.cbrt((positive('density', p.density) * wiShort) / (positive('% critical speed', p.percentCritical) * Math.sqrt(positive('D', p.D))));
}
export { G };
