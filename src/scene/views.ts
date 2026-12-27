import { l, type L } from '../i18n';
import type { Overlays } from '../store/store';
import type { Layout } from './layout';
import type { V3 } from './geo';

export const VIEW_IDS = ['full', 'front', 'side', 'top', 'drive', 'mesh', 'chamber1', 'chamber2', 'diaphragm', 'bearing', 'cross', 'section', 'exploded', 'torque', 'material', 'temperature', 'anatomy'] as const;
export type ViewId = (typeof VIEW_IDS)[number];
export const VIEW_NAMES: Record<ViewId, L> = {
  full: l('Full view', 'Gesamtansicht'), front: l('Front', 'Vorne'), side: l('Side', 'Seite'), top: l('Top', 'Oben'), drive: l('Drive station', 'Antriebsstation'), mesh: l('Gear mesh', 'Zahneingriff'),
  chamber1: l('Inside chamber 1', 'In Kammer 1'), chamber2: l('Inside chamber 2', 'In Kammer 2'), diaphragm: l('Diaphragm', 'Trennwand'), bearing: l('Main bearing', 'Hauptlager'),
  cross: l('Charge cross-section', 'Querschnitt Füllung'), section: l('Longitudinal section', 'Längsschnitt'), exploded: l('Exploded view', 'Explosionsansicht'), torque: l('Torque flow', 'Drehmomentfluss'),
  material: l('Material flow', 'Materialfluss'), temperature: l('Temperature', 'Temperatur'), anatomy: l('Maintenance anatomy', 'Wartungsansicht'),
};
export interface ViewSetup { eye: V3; at: V3; section?: 'long' | 'cross' | 'gear' | 'mill'; overlays?: Partial<Overlays>; explode?: number; transparent?: boolean; temperature?: boolean; anatomy?: boolean; inside?: boolean; /** shafts in slow motion */ slow?: boolean }

export function viewSetup(id: ViewId, L: Layout, drive: string): ViewSetup {
  const y = L.axisY, m = L.xEnd / 2, geared = drive === 'single' || drive === 'dual', central = drive === 'central';
  const gz = geared ? L.pz : L.shellOut + 1;
  switch (id) {
    case 'full': return { eye: [m + 13, y + 9.5, 25], at: [m + 2.6, y - 0.6, 0.6] };
    case 'front': return { eye: [L.xIn - 17, y + 1, 1], at: [0, y, 0.6] };
    case 'side': return { eye: [m + 2, y + 1, 26], at: [m + 2, y - 0.3, 0] };
    case 'top': return { eye: [m + 2, y + 27, 1.5], at: [m + 2, y, 0.2] };
    case 'drive': return central ? { eye: [L.central.gearX + 1, y + 4, 9.5], at: [L.central.gearX + 2, y - 0.3, 0], slow: true } : geared ? { eye: [L.gb.x + 4.2, L.py + 4.2, L.gb.zMotor + 8.2], at: [L.gb.x + 0.7, L.py - 0.1, L.pz + 0.4], slow: true } : { eye: [L.gearX + 6, y + 3, 9], at: [L.gearX, y, 0], slow: true };
    case 'mesh': return geared ? { eye: [L.gearX + 2.5, L.py + 1.25, L.pz + 0.75], at: [L.gearX + 0.2, L.py + 0.16, L.pz - 0.3], section: 'gear', slow: true } : { eye: [L.gearX + 4, y + 2, 7], at: [L.gearX, y, 1], transparent: true, slow: true };
    case 'chamber1': return { eye: [0.25, y + L.R * 0.62, -L.R * 0.32], at: [L.x1, y - L.R * 0.42, L.R * 0.18], inside: true };
    case 'chamber2': return L.two ? { eye: [L.x2 + 0.3, y + L.R * 0.62, -L.R * 0.32], at: [L.x2 + 5.5, y - L.R * 0.45, L.R * 0.12], inside: true } : { eye: [L.x1 - 0.3, y + L.R * 0.6, -L.R * 0.3], at: [1, y - L.R * 0.4, 0.3], inside: true };
    case 'diaphragm': return { eye: [L.two ? L.x1 - 2.6 : L.x3 - 2.6, y + L.R * 0.75, -5.4], at: [L.two ? L.x1 + 0.2 : L.x3, y + 0.15, 0], section: 'long' };
    case 'bearing': return L.slide ? { eye: [L.xIn - 3.4, y - L.ringR * 0.75, -5.2], at: [L.xIn, y - L.ringR * 0.9, 0], transparent: true } : { eye: [L.xOut + 2.4, y - 0.4, -5.2], at: [L.xOut, y - 0.55, 0], section: 'long' };
    case 'cross': return { eye: [-7.8, y + 0.35, -0.6], at: [2, y - 0.2, 0.05], section: 'cross', overlays: { charge: true } };
    case 'section': return { eye: [m - 0.5, y + 3.2, -15.5], at: [m, y - 0.25, 0], section: 'long' };
    case 'exploded': return { eye: [m + 15, y + 13, 29], at: [m + 3, y + 0.6, 1], explode: 1 };
    case 'torque': return central ? { eye: [L.central.gearX + 4, y + 6, 15], at: [L.central.gearX - 2, y - 0.4, 0], overlays: { torque: true }, slow: true, transparent: true } : { eye: [L.gearX + 9.5, y + 5.5, gz + 12], at: [L.gearX + 1.2, y - 0.8, gz * 0.7], overlays: { torque: true }, slow: true, transparent: true };
    case 'material': return { eye: [m - 3, y + 8.5, -32], at: [m + 0.8, y + 3, -2], section: 'mill', overlays: { material: true, air: true } };
    case 'temperature': return { eye: [m + 13, y + 7, 21], at: [m + 3, y - 0.8, 1], temperature: true, transparent: true };
    case 'anatomy': return { eye: [m + 12, y + 6.5, 20], at: [m + 3, y - 0.8, 1], anatomy: true, transparent: true };
  }
}
