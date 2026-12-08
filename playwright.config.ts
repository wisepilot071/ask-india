import { defineConfig, devices } from '@playwright/test';

// Runs against a production build on its own port. No provider keys are set here on purpose, so
// the "no search-data provider" path is what gets tested. Tests tagged @live call OpenAlex and Crossref.
const PORT = Number(process.env.E2E_PORT || 3072);

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 20_000 },
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 780 } } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/help`,
    reuseExistingServer: false,
    timeout: 120_000,
    // Keep keys out of the test server even if a developer has them in .env.local.
    env: { DATAFORSEO_LOGIN: '', DATAFORSEO_PASSWORD: '', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_ANON_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '' },
  },
});
