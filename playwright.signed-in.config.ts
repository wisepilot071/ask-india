import fs from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Signed-in journey against the real Supabase project. Needs NEXT_PUBLIC_SUPABASE_* and the two
// E2E_USER_* test accounts in .env.local (gitignored). Search-suggestion and AI keys stay blank.
for (const line of fs.existsSync('.env.local') ? fs.readFileSync('.env.local', 'utf8').split(/\r?\n/) : []) {
  const m = /^(E2E_USER_[AB]_(?:EMAIL|PASSWORD))=(.*)$/.exec(line);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const PORT = Number(process.env.E2E_PORT || 3074);

export default defineConfig({
  testDir: 'tests/signed-in',
  timeout: 120_000,
  expect: { timeout: 25_000 },
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure', acceptDownloads: true },
  projects: [{ name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } }],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/help`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { FREE_SUGGESTIONS: '0', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', SERPAPI_API_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '' },
  },
});
