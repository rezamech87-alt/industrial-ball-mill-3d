/** Every selectable component. Names and explanations are in content/components.ts. */
export const PART_IDS = [
  'foundation', 'shell', 'heads', 'mainBearings', 'slideShoes', 'feed', 'liner1', 'liner2', 'diaphragm', 'dischargeDiaphragm', 'balls', 'dischargeHousing',
  'girthGear', 'pinion', 'pinionBearings', 'gearGuard', 'spray', 'lsCoupling', 'gearbox', 'gears', 'hsCoupling',
  'motor', 'stator', 'rotor', 'slipRings', 'starter', 'auxDrive', 'planetary', 'torsionShaft', 'ringMotor',
  'lube', 'elevator', 'separator', 'returnLine', 'filter', 'fan', 'water', 'platforms', 'cabinet', 'sump',
] as const;
export type PartId = (typeof PART_IDS)[number];

/** Covers that the "transparent view" makes see-through. Everything else stays solid and keeps moving. */
export const COVERS: ReadonlySet<PartId> = new Set<PartId>(['shell', 'heads', 'mainBearings', 'slideShoes', 'dischargeHousing', 'gearGuard', 'gearbox', 'motor', 'planetary', 'elevator', 'separator', 'filter', 'feed', 'liner1', 'liner2', 'ringMotor']);
/** Plant equipment beside the mill: shown as glass in the material view, so that it does not hide the mill. */
export const PLANT: ReadonlySet<PartId> = new Set<PartId>(['elevator', 'separator', 'filter', 'returnLine', 'fan']);
/** Parts that the longitudinal section cuts open. */
export const SECTIONED: ReadonlySet<PartId> = new Set<PartId>(['shell', 'heads', 'liner1', 'liner2', 'diaphragm', 'dischargeDiaphragm', 'mainBearings', 'slideShoes', 'dischargeHousing', 'gearGuard', 'girthGear', 'feed', 'ringMotor', 'platforms', 'elevator', 'returnLine', 'filter', 'separator', 'fan', 'water', 'sump', 'planetary']);
