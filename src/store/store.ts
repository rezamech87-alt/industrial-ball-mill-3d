import { create } from 'zustand';
import type { Config } from '../config/types';
import { DEFAULT_CONFIG } from '../config/defaults';
import { hasErrors, validate } from '../config/compatibility';
import { Engine } from '../sim/engine';
import type { FaultId } from '../sim/faults';
import type { PartId } from '../content/parts';
import type { ViewId } from '../scene/views';
import type { L, Lang } from '../i18n';

export type Quality = 'low' | 'medium' | 'high';
export type LeftTab = 'operate' | 'configure' | 'components' | 'faults' | 'academy' | 'glossary';
export type RightTab = 'details' | 'calculator' | 'monitoring' | 'compare';
export interface Overlays { torque: boolean; material: boolean; air: boolean; charge: boolean; labels: boolean }

/** The simulation is one mutable object. React reads it again whenever "tick" changes (8 times per second). */
export const engine = new Engine(DEFAULT_CONFIG);
/** read-only access for the browser tests */
if (typeof window !== 'undefined') (window as unknown as { __mill: Engine }).__mill = engine;

interface AppState {
  lang: Lang; tick: number; config: Config;
  timeFactor: number; paused: boolean;
  /** picture of the shafts in slow motion, so that teeth and blades can be followed with the eye */
  slowShafts: boolean;
  view: ViewId; viewStamp: number; overlays: Overlays; temperature: boolean; anatomy: boolean; section: 'none' | 'long' | 'cross' | 'gear' | 'mill'; explode: number;
  transparent: boolean; coverTransparency: number; partTransparency: Partial<Record<PartId, number>>;
  selected: PartId | null; follow: boolean; followStage: number; quality: Quality; sound: boolean; sensor: string | null;
  recording: boolean; tour: boolean; notice: L | null;
  leftTab: LeftTab; rightTab: RightTab; leftOpen: boolean; rightOpen: boolean; bottomOpen: boolean; lesson: string | null;
  fps: number;
  set: (p: Partial<AppState>) => void;
  applyConfig: (c: Config, running?: boolean) => boolean;
  refresh: () => void;
  select: (p: PartId | null) => void;
  setFault: (f: FaultId | null, severity?: number) => void;
  notify: (t: L | null) => void;
}
const small = typeof window !== 'undefined' && window.innerWidth < 1100;
const storedLang = (): Lang => { try { return localStorage.getItem('mill-lang') === 'de' ? 'de' : 'en'; } catch { return 'en'; } };

export const useStore = create<AppState>((set, get) => ({
  lang: storedLang(), tick: 0, config: DEFAULT_CONFIG, timeFactor: 1, paused: false, slowShafts: false,
  view: 'full', viewStamp: 0, overlays: { torque: false, material: false, air: false, charge: false, labels: false }, temperature: false, anatomy: false, section: 'none', explode: 0,
  transparent: false, coverTransparency: 82, partTransparency: {}, selected: null, follow: false, followStage: 0, quality: small ? 'low' : 'medium', sound: false, sensor: null,
  recording: false, tour: false, notice: null,
  leftTab: 'operate', rightTab: 'details', leftOpen: !small, rightOpen: !small, bottomOpen: !small, lesson: null, fps: 0,
  set: (p) => set(p),
  applyConfig: (c, running = true) => {
    if (hasErrors(validate(c))) return false;
    engine.setConfig(c, running);
    set({ config: c, tick: get().tick + 1, selected: null, partTransparency: {}, follow: false });
    return true;
  },
  refresh: () => set({ tick: get().tick + 1 }),
  select: (selected) => set({ selected, ...(selected ? { rightTab: 'details' as const } : {}) }),
  setFault: (f, severity) => { engine.setFault(f, severity); set({ tick: get().tick + 1 }); },
  notify: (notice) => { set({ notice }); if (notice) setTimeout(() => { if (get().notice === notice) set({ notice: null }); }, 6500); },
}));
if (typeof window !== 'undefined') (window as unknown as { __store: typeof useStore }).__store = useStore;
export const useLang = () => useStore((s) => s.lang);
