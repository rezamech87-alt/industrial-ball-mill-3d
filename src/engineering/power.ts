import { G, inRange, num, positive } from './guard';

/** Mill power (section 24). Empirical estimate with the ball charge only. */
export const netPower = (D: number, J: number, charge: number, rpm: number) =>
  0.2846 * positive('D', D) * (1.073 - inRange('J', J, 0, 1)) * num('ball charge', charge) * num('rpm', rpm);
export const omega = (rpm: number) => (num('rpm', rpm) * 2 * Math.PI) / 60;
/** kNm from kW and rpm */
export const torqueFromPower = (kW: number, rpm: number) => num('power', kW) / omega(positive('rpm', rpm));
/** Effective torque arm of the charge in m */
export const torqueArm = (torquekNm: number, charge: number) => num('torque', torquekNm) / (positive('ball charge', charge) * G);
export const throughEfficiency = (kW: number, eta: number) => num('power', kW) / inRange('efficiency', eta, 0.01, 1);
/** Nm from kW and rpm */
export const motorTorque = (kW: number, rpm: number) => (9550 * num('power', kW)) / positive('rpm', rpm);
