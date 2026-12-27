// Step 1. Takes every part of the machine out of the web simulator and writes it as raw geometry for Blender.
// Run from the project folder: node blender/export_machine.mjs OUTPUT_FOLDER
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch { pw = req(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }
const out = path.resolve(process.argv[2] ?? 'blender/work'); fs.mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 4199 }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch(); const page = await browser.newPage();
page.on('pageerror', (e) => console.log('page error', e.message));
await page.goto('http://localhost:4199/'); 
const data = await page.evaluate(async () => {
  const { buildMachine } = await import('/src/scene/buildMachine.ts');
  const { DEFAULT_CONFIG } = await import('/src/config/defaults.ts');
  const { trainAngles } = await import('/src/sim/kinematics.ts');
  const m = buildMachine(DEFAULT_CONFIG);
  const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const parts = [], groups = {};
  for (const [n, g] of Object.entries(m.groups)) groups[n] = g.position.toArray();
  m.root.traverse((o) => {
    if (!o.isMesh || o === m.buckets) return;
    let hidden = false; for (let q = o; q; q = q.parent) if (!q.visible) hidden = true;
    const g = o.geometry, pos = new Float32Array(g.attributes.position.array), idx = g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
    let group = 'root'; for (let q = o.parent; q; q = q.parent) if (m.groups[q.name]) { group = q.name; break; }
    parts.push({ group, part: o.userData.part ?? 'none', kind: o.material.userData.kind, hidden, inst: o.isInstancedMesh ? b64(new Float32Array(o.instanceMatrix.array.slice(0, o.count * 16))) : null, pos: b64(pos), idx: b64(idx) });
  });
  const a0 = trainAngles(0, m.config, 1), a1 = trainAngles(1, m.config, 1), train = {};
  for (const k in a0) train[k] = [a0[k], a1[k] - a0[k]];
  return { parts, groups, train, layout: m.layout, design: m.design, config: m.config, triangles: m.triangles };
});
fs.writeFileSync(path.join(out, 'machine.json'), JSON.stringify(data));
console.log(data.parts.length, 'parts,', Math.round(data.triangles), 'triangles'); console.log(JSON.stringify(data.train), JSON.stringify(data.groups));
console.log([...new Set(data.parts.map((p) => `${p.group}/${p.part}/${p.kind}${p.hidden ? '(hidden)' : ''}`))].join(' '));
console.log('net kW', data.design.netkW, 'rpm', data.design.millRpm, 'nc', data.design.criticalRpm, 'balls1 t', data.design.balls1, JSON.stringify(data.layout));
await browser.close(); await server.close();
