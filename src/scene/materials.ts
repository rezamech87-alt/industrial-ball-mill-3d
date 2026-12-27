import * as THREE from 'three';
import type { PartId } from '../content/parts';

/** Surface kinds. Every component gets its own copy, so each one can be made transparent or coloured alone. */
interface Kind { color: string; rough: number; metal: number; map?: 'steel' | 'concrete' | 'lamination'; emissive?: string; double?: boolean; opacity?: number }
const KINDS = {
  shell: { color: '#7f898f', rough: 0.58, metal: 0.45, map: 'steel' },
  painted: { color: '#5d6b74', rough: 0.5, metal: 0.25, map: 'steel' },
  housing: { color: '#3f6275', rough: 0.45, metal: 0.25 },
  motorPaint: { color: '#5b6f63', rough: 0.45, metal: 0.25 },
  aux: { color: '#b98a24', rough: 0.45, metal: 0.2 },
  steel: { color: '#b9c0c4', rough: 0.32, metal: 0.85 },
  gear: { color: '#a5adb1', rough: 0.34, metal: 0.82 },
  gearBody: { color: '#6f787d', rough: 0.55, metal: 0.55 },
  liner: { color: '#8b8781', rough: 0.42, metal: 0.7 },
  liner2: { color: '#7d7f80', rough: 0.4, metal: 0.72 },
  slot: { color: '#14171a', rough: 0.9, metal: 0.1 },
  bolt: { color: '#c7cccf', rough: 0.35, metal: 0.85 },
  bronze: { color: '#b08a4b', rough: 0.4, metal: 0.75 },
  copper: { color: '#c4713c', rough: 0.35, metal: 0.8 },
  lamination: { color: '#8f979c', rough: 0.5, metal: 0.6, map: 'lamination' },
  rubber: { color: '#26292b', rough: 0.9, metal: 0 },
  sheet: { color: '#9aa3a7', rough: 0.5, metal: 0.45 },
  guard: { color: '#8a7b3e', rough: 0.55, metal: 0.3 },
  yellow: { color: '#d9a919', rough: 0.55, metal: 0.1 },
  concrete: { color: '#8f918f', rough: 0.95, metal: 0, map: 'concrete' },
  floor: { color: '#4a5055', rough: 0.95, metal: 0, map: 'concrete' },
  frame: { color: '#525c62', rough: 0.6, metal: 0.4 },
  cabinet: { color: '#c3c8c8', rough: 0.5, metal: 0.1 },
  dark: { color: '#2a2f33', rough: 0.7, metal: 0.3 },
  oil: { color: '#3f93c4', rough: 0.2, metal: 0.1, emissive: '#1d5f8a' },
  pipe: { color: '#4f7f96', rough: 0.4, metal: 0.5 },
  lubricant: { color: '#1c1a15', rough: 0.25, metal: 0.2 },
  water: { color: '#4aa3d6', rough: 0.3, metal: 0.3 },
  hiVis: { color: '#e2701e', rough: 0.8, metal: 0 },
  trousers: { color: '#39454f', rough: 0.9, metal: 0 },
  skin: { color: '#c29a7c', rough: 0.8, metal: 0 },
  helmet: { color: '#f3f3ee', rough: 0.4, metal: 0 },
  lamp: { color: '#dfe9ee', rough: 0.4, metal: 0, emissive: '#5fb884' },
} satisfies Record<string, Kind>;
export type MatKind = keyof typeof KINDS;

function seeded(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas'); el.width = w; el.height = h; draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** light grey maps: the kind colour is multiplied with them */
const makeTextures = () => ({
  steel: canvasTexture(512, 512, (c) => {
    const r = seeded(11); c.fillStyle = '#e9e9e7'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      c.fillStyle = r() > 0.42 ? `rgba(120,104,90,${0.02 + r() * 0.07})` : `rgba(255,255,255,${0.03 + r() * 0.08})`;
      const x = r() * 512, y = r() * 512, w = 12 + r() * 90, h = 3 + r() * 26;
      for (const dx of [0, -512]) for (const dy of [0, -512]) { c.beginPath(); c.ellipse(x + dx, y + dy, w, h, 0, 0, 7); c.fill(); }
    }
    for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(${r() > 0.5 ? '70,62,56' : '255,255,255'},${r() * 0.13})`; c.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 2); }
  }),
  concrete: canvasTexture(512, 512, (c) => {
    const r = seeded(23); c.fillStyle = '#e2e2de'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 240; i++) { c.fillStyle = `rgba(${r() > 0.5 ? '130,130,126' : '255,255,252'},${0.01 + r() * 0.035})`; c.beginPath(); c.ellipse(r() * 512, r() * 512, 30 + r() * 70, 25 + r() * 50, r() * 3, 0, 7); c.fill(); }
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(60,60,58,${r() * 0.16})`; c.fillRect(r() * 512, r() * 512, 2, 2); }
  }),
  lamination: canvasTexture(256, 8, (c) => { for (let x = 0; x < 256; x += 4) { const v = 170 + ((x * 37) % 60); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, 0, 3, 8); c.fillStyle = '#5d6165'; c.fillRect(x + 3, 0, 1, 8); } }),
});

export type PartMaterial = THREE.MeshStandardMaterial & { userData: { part: PartId | null; kind: MatKind; color: THREE.Color; emissive: THREE.Color; band?: number; soft: number } };

/** Owns every material of the machine and applies transparency, cut planes, selection and temperature colours. */
export class MaterialLibrary {
  private textures = makeTextures();
  readonly all = new Map<string, PartMaterial>();
  /** colour of cut faces */
  private cutColor = new THREE.Color('#c96a1c');

  /** soft: how solid a blurred (fast turning) part looks, 1 = sharp part */
  get(part: PartId | null, kind: MatKind, band?: number, soft = 1): PartMaterial {
    const key = `${part}|${kind}|${band ?? ''}|${soft}`;
    let m = this.all.get(key);
    if (!m) {
      const k: Kind = KINDS[kind];
      m = new THREE.MeshStandardMaterial({ color: k.color, roughness: k.rough, metalness: k.metal, map: k.map ? this.textures[k.map] : null, emissive: k.emissive ?? '#000000', emissiveIntensity: 1 }) as PartMaterial;
      m.userData = { part, kind, color: new THREE.Color(k.color), emissive: new THREE.Color(k.emissive ?? '#000000'), band, soft };
      if (soft < 1) { m.transparent = true; m.opacity = soft; m.depthWrite = false; }
      const cut = this.cutColor;
      // Back faces of a cut solid are painted flat: this makes the cut look closed.
      m.onBeforeCompile = (s) => {
        s.uniforms.uCut = { value: cut };
        s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 uCut;\nvoid main() {')
          .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n#ifdef DOUBLE_SIDED\n if (!gl_FrontFacing) gl_FragColor = vec4(uCut * 0.5, opacity);\n#endif');
      };
      this.all.set(key, m);
    }
    return m;
  }
  dispose() { for (const m of this.all.values()) m.dispose(); for (const t of Object.values(this.textures)) t.dispose(); }
}
/** Blue (cold) to red (hot) for the temperature view, 25 to 140 °C. */
export function temperatureColor(t: number, out = new THREE.Color()) {
  const x = Math.min(1, Math.max(0, (t - 25) / 115));
  const stops = [[0, 0x2f6fb5], [0.3, 0x35a596], [0.5, 0xb9b93c], [0.72, 0xe08a26], [1, 0xb3281a]] as const;
  for (let i = 1; i < stops.length; i++) if (x <= stops[i][0]) return out.set(stops[i - 1][1]).lerp(new THREE.Color(stops[i][1]), (x - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
  return out.set(stops[4][1]);
}
