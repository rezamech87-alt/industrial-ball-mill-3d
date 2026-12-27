import { expect, test as base, type Page } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';

type W = { __store: { getState(): any }; __mill: any; __applyView(v: string): void; __scene: any; __gl: any };
/** Every test fails when the browser reports an error. */
const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/');
    await page.waitForFunction(() => !!(window as unknown as W).__gl && !!(window as unknown as W).__scene?.machine, null, { timeout: 60_000 });
    await page.evaluate(() => (window as unknown as W).__store.getState().set({ quality: 'low' }));
    await use(page);
    expect(errors).toEqual([]);
  },
});
const run = <T,>(p: Page, f: (w: W) => T) => p.evaluate(`(${f.toString()})(window)`) as Promise<T>;

test('starts in stable grinding and shows the safety sentence', async ({ app }) => {
  await expect(app.getByText('Stable grinding').first()).toBeVisible();
  await expect(app.getByText('Educational simulator. Not for equipment selection, safety design or real mill operation.')).toBeVisible();
  expect(await run(app, (w) => w.__mill.rpm)).toBeCloseTo(14.904, 2);
});

test('switches the whole interface to German', async ({ app }) => {
  await app.getByRole('button', { name: /Deutsch/ }).click();
  await expect(app.getByRole('heading', { name: 'Industrieller Kugelmühlen-3D-Simulator' })).toBeVisible();
  for (const [tab, text] of [['Auslegen', 'Mühlentyp'], ['Bauteile', 'Zahnkranz'], ['Fehler', 'Überfüllte Mühle'], ['Lektionen', 'Überblick Kugelmühle'], ['Glossar', 'Zahnkranz']]) {
    await app.getByRole('tab', { name: tab }).click(); await expect(app.getByRole('tabpanel').first()).toContainText(text);
  }
  await expect(app.locator('html')).toHaveAttribute('lang', 'de');
});

test('stop, protective interlock and start work with the buttons', async ({ app }) => {
  await run(app, (w) => w.__store.getState().set({ timeFactor: 20 }));
  await app.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect.poll(() => run(app, (w) => w.__mill.phase), { timeout: 60_000 }).toBe('stopped');
  await app.getByRole('button', { name: 'Start mill' }).click();
  await expect.poll(() => run(app, (w) => w.__mill.phase), { timeout: 60_000 }).toMatch(/cascading|feeding|stable/);
  await app.getByRole('button', { name: 'Auxiliary drive' }).click(); // must be refused while the main drive runs
  expect(await run(app, (w) => w.__mill.phase)).not.toBe('auxiliary');
});

test('frozen charge monitoring trips the drive', async ({ app }) => {
  await run(app, (w) => { w.__store.getState().setFault('frozenCharge'); w.__mill.reset(false); w.__store.getState().set({ timeFactor: 5 }); });
  await app.getByRole('button', { name: 'Start mill' }).click();
  await expect.poll(() => run(app, (w) => !!w.__mill.tripReason), { timeout: 60_000 }).toBe(true);
  await expect(app.getByTestId('alarms')).toContainText(/charge/i);
});

test('all 17 views open and every mill, drive and support type can be built', async ({ app }) => {
  test.setTimeout(120_000);
  for (const v of ['front', 'side', 'top', 'drive', 'mesh', 'chamber1', 'chamber2', 'diaphragm', 'bearing', 'cross', 'section', 'exploded', 'torque', 'material', 'temperature', 'anatomy', 'full']) {
    await app.evaluate((id) => (window as unknown as W).__applyView(id), v); await app.waitForTimeout(150);
    expect(await run(app, (w) => w.__store.getState().view)).toBe(v);
  }
  const built = await run(app, (w) => {
    const out: string[] = [], s = () => w.__store.getState(), base = s().config;
    return (async () => {
      for (const drive of ['single', 'dual', 'central', 'gearless']) for (const support of ['trunnion', 'slideshoe']) {
        if (!s().applyConfig({ ...base, drive, support, motor: drive === 'gearless' ? 'vfd' : base.motor })) { out.push(`${drive} ${support} refused`); continue; }
        await new Promise((r) => setTimeout(r, 1500));
        // no part may float outside the plant
        const L = w.__scene.machine.layout; for (const [p, b] of w.__scene.machine.bounds) if (b.min.x < -25 || b.max.x > L.xEnd + 25 || b.min.y < -2.5 || b.max.y > 32 || b.min.z < -25 || b.max.z > 20) out.push(`${drive} ${p} is outside`);
        const g = w.__scene.machine.bounds.get('gears'), h = w.__scene.machine.bounds.get(drive === 'central' ? 'planetary' : 'gearbox');
        if (g && h && (g.max.x > h.max.x + 2 || g.min.x < h.min.x - 2)) out.push(`${drive}: gears outside the housing`);
      }
      return out;
    })() as unknown as string[];
  });
  expect(built).toEqual([]);
});

test('mill types with their real menus, blocked combination explains why', async ({ app }) => {
  const mill = app.locator('header select').nth(0), drive = app.locator('header select').nth(1);
  for (const m of ['B', 'C', 'D']) { await mill.selectOption(m); await expect.poll(() => run(app, (w) => w.__mill.config.millType)).toBe(m); }
  await drive.selectOption('central'); await expect(app.getByRole('status').first()).toBeVisible();
  expect(await run(app, (w) => w.__mill.config.drive)).not.toBe('central');
});

test('every fault opens with its explanation and can be removed', async ({ app }) => {
  await app.getByRole('tab', { name: 'Faults' }).click();
  await app.getByRole('button', { name: 'Blocked spray nozzle' }).click();
  await expect(app.getByRole('tabpanel').first()).toContainText('What you notice');
  const ids = await run(app, (w) => { const s = w.__store.getState(), bad: string[] = []; for (const f of ['overfilled', 'lowBalls', 'diaphragmBroken', 'looseLiner', 'misalignment', 'brokenTooth', 'pitting', 'lostOilFilm', 'cementHot']) { s.setFault(f); w.__mill.advance(0.1, 60); if (w.__mill.faultId !== f || !Number.isFinite(w.__mill.motorPower)) bad.push(f); } s.setFault(null); return bad; });
  expect(ids).toEqual([]);
});

test('lesson, quiz and calculators', async ({ app }) => {
  await app.getByRole('tab', { name: 'Lessons' }).click();
  await app.getByRole('button', { name: /Critical speed/ }).click();
  await expect(app.getByRole('tabpanel').first()).toContainText('20.17');
  await app.getByRole('button', { name: 'Advanced' }).click();
  await app.getByRole('button', { name: 'lower', exact: true }).click();
  await expect(app.getByText('Correct.')).toBeVisible();
  await app.getByRole('tab', { name: 'Calculators' }).click();
  const d = app.getByLabel('Internal diameter D').first(); await d.fill('5'); await expect(app.getByRole('tabpanel').nth(1)).toContainText('18.92');
  await d.fill('0'); await expect(app.getByRole('tabpanel').nth(1)).not.toContainText('NaN');
  for (const tab of ['Monitoring', 'Compare', 'Details']) { await app.getByRole('tab', { name: tab }).click(); await expect(app.getByRole('tabpanel').nth(1)).not.toBeEmpty(); }
});

test('JSON export and import', async ({ app }, info) => {
  await app.getByRole('tab', { name: 'Configure' }).click();
  const [file] = await Promise.all([app.waitForEvent('download'), app.getByRole('button', { name: 'Export JSON' }).click()]);
  const path = info.outputPath('mill.json'); await file.saveAs(path);
  const data = JSON.parse(readFileSync(path, 'utf8')); expect(data.format).toBe('ball-mill-simulator/1');
  data.config.J = 0.31;
  await app.locator('input[type=file]').setInputFiles({ name: 'mill.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await expect.poll(() => run(app, (w) => w.__mill.config.J)).toBe(0.31);
  await app.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('nonsense') });
  await expect(app.getByRole('status').filter({ hasText: 'not valid JSON' })).toBeVisible();
});

test('records a video of the 3D view', async ({ app }, info) => {
  await app.getByRole('button', { name: 'Record video' }).click();
  await expect(app.getByText('Recording')).toBeVisible(); await app.waitForTimeout(4000);
  const [file] = await Promise.all([app.waitForEvent('download'), app.getByRole('button', { name: 'Stop and save' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^ball-mill-.*\.(webm|mp4)$/);
  const path = info.outputPath('v'); await file.saveAs(path); expect(statSync(path).size).toBeGreaterThan(5000);
});

test('transparent view, sliders and pause', async ({ app }) => {
  await app.getByRole('button', { name: 'Transparent view' }).click(); expect(await run(app, (w) => w.__store.getState().transparent)).toBe(true);
  await app.getByRole('tab', { name: 'Parts' }).click(); await app.getByRole('button', { name: 'Mill shell' }).click();
  await expect(app.getByRole('tabpanel').nth(1)).toContainText('Transparency');
  await app.getByRole('button', { name: 'Pause simulation' }).click(); await app.waitForTimeout(600);
  const a = await run(app, (w) => w.__mill.time); await app.waitForTimeout(1200); expect(await run(app, (w) => w.__mill.time)).toBe(a);
});

test('fits on a phone without sideways scrolling', async ({ app }) => {
  await app.setViewportSize({ width: 390, height: 800 }); await app.waitForTimeout(500);
  expect(await app.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(app.getByRole('button', { name: /Deutsch/ })).toBeInViewport();
});

test('all parts of one shaft show the same speed: slow motion is sharp, real speed is blurred', async ({ app }) => {
  const state = () => run(app, (w) => {
    const m = w.__scene.machine, blurred = [...m.shafts].filter(([, s]: any) => s.blurred).map(([n]: any) => n);
    const wrong = [...m.shafts].filter(([, s]: any) => s.sharp.some((o: any) => o.visible === s.blurred) || s.swept.some((o: any) => o.visible !== s.blurred)).map(([n]: any) => n);
    // coupling, fan, rotor bars and gear of the motor shaft sit in one turning group
    const groups = new Set(m.shafts.get('motor').sharp.map((o: any) => o.parent.name));
    return { blurred, wrong, groups: [...groups], rate: w.__mill.shown.rate };
  });
  await app.evaluate(() => (window as unknown as W).__applyView('drive'));
  await expect(app.getByTestId('slow-note')).toContainText('990 rpm');
  await expect.poll(async () => (await state()).blurred, { timeout: 60_000 }).toEqual([]);
  const slow = await state(); expect(slow.rate).toBeLessThanOrEqual(1 / 40); expect(slow.wrong).toEqual([]); expect(slow.groups).toEqual(['motor1']);
  await app.getByRole('button', { name: 'Slow shafts' }).click();
  await expect.poll(async () => (await state()).blurred, { timeout: 30_000 }).toContain('motor');
  expect((await state()).wrong).toEqual([]); await expect(app.getByText('Fast shafts look blurred')).toBeVisible();
});
