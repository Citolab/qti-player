import { defineConfig } from 'playwright/test'

/**
 * e2e/: our two Wikiwijs pages next to the official Wikiwijs Toetsen players, step by step.
 * - `recorded` (the default, `pnpm test:e2e`): our page against what the official player showed, from e2e/recorded. No network needed.
 * - `live` (`pnpm test:e2e:live`): both players at the same time, and the recording against the official player of today.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 300_000,
  // one at a time: the official site is someone else's server
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://localhost:5199', viewport: { width: 1600, height: 1300 }, actionTimeout: 10_000, trace: 'retain-on-failure' },
  // a port of its own: a dev server that is already running may serve another version of qti-components
  webServer: { command: 'pnpm vite --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: false },
  projects: [{ name: 'recorded' }, { name: 'live' }],
})
