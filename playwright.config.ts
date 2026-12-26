import { defineConfig } from '@playwright/test';

// The 3D view is drawn by the processor in the test machine, so everything takes longer than on a real graphics chip.
export default defineConfig({
  testDir: 'e2e', timeout: 90_000, expect: { timeout: 20_000 }, fullyParallel: true, workers: 3, retries: 0, reporter: 'list',
  use: {
    baseURL: 'http://localhost:4174', viewport: { width: 1360, height: 800 }, acceptDownloads: true,
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'npx vite preview --port 4174 --strictPort', url: 'http://localhost:4174', reuseExistingServer: false },
});
