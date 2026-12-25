import { defineConfig } from '@playwright/test';

const PORT = 8799;
export default defineConfig({
  testDir: 'tests/online',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 800, height: 500 } },
  webServer: {
    // The real built Worker, with the test-only "give me this item" message switched on.
    command: 'npm run serve:test',
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: true,
    timeout: 90_000,
  },
});
