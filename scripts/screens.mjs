// Captures the main pages at phone, tablet and desktop widths for design review.
// Usage: node scripts/screens.mjs <outDir> [baseUrl]. Signs in with the E2E_USER_A test account from .env.local,
// builds a throwaway project (one real source, one checked excerpt) for the project page, then deletes it.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const out = process.argv[2] || 'docs/redesign/shots';
const base = process.argv[3] || 'http://localhost:3073';
const env = Object.fromEntries((fs.existsSync('.env.local') ? fs.readFileSync('.env.local', 'utf8') : '').split(/\r?\n/)
  .filter((l) => /^E2E_USER_A_/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
fs.mkdirSync(out, { recursive: true });
const DOI = '10.1001/jamapediatrics.2015.3753';

const widths = [[360, 780], [768, 1024], [1440, 900]];
const pages = [
  ['home', '/', null, false],
  ['report', '/report?q=toys', async (p) => { await p.waitForFunction(() => !document.body.innerText.includes('Still loading'), null, { timeout: 45000 }).catch(() => {}); }, false],
  ['report-panel', '/report?q=toys', async (p) => {
    await p.waitForTimeout(2500);
    await p.locator('.rOpen').nth(2).click().catch(() => {});
    await p.waitForTimeout(400);
  }, false],
  ['wikipedia', '/report?q=toys', async (p) => {
    await p.waitForTimeout(1500);
    await p.getByRole('radio', { name: /^Toy\b/ }).first().check().catch(() => {});
    await p.waitForSelector('.wikiChart', { timeout: 20000 }).catch(() => {});
    await p.locator('.wikiChart').focus().catch(() => {});
    await p.keyboard.press('End'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
    await p.waitForTimeout(300);
  }, '.wiki'],
  ['sources', `/sources?doi=${encodeURIComponent(DOI)}`, async (p) => { await p.waitForSelector('.doiResult', { timeout: 30000 }).catch(() => {}); await p.getByText('Abstract', { exact: true }).first().click().catch(() => {}); }, false],
];

const browser = await chromium.launch();
let projectId = null;
for (const [w, h] of widths) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  if (env.E2E_USER_A_EMAIL) {
    await page.goto(base + '/login?next=/workspace');
    await page.locator('#em').fill(env.E2E_USER_A_EMAIL);
    await page.locator('#pw').fill(env.E2E_USER_A_PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('heading', { name: 'Start a project' }).waitFor({ timeout: 20000 }).catch(() => console.log('sign-in did not finish at', w));
  }
  if (!projectId && env.E2E_USER_A_EMAIL) {
    const c = await page.request.post(base + '/api/workspace', { data: { title: 'Electronic toys and preschool learning', question: 'Do electronic toys improve preschool learning?', method: 'literature_review' } });
    projectId = (await c.json()).id;
    await page.request.post(`${base}/api/workspace/${projectId}/items`, { data: { type: 'source', sourceKey: 'doi:' + DOI } });
    await page.request.post(`${base}/api/workspace/${projectId}/items`, { data: { type: 'question', text: 'toys for 3 year olds', origin: { kind: 'suggestion', seed: 'toys', sources: ['google'], retrievedAt: new Date().toISOString(), locale: 'India' } } });
    const d = await (await page.request.get(`${base}/api/workspace/${projectId}`)).json();
    const src = d.sources[0];
    const words = (src?.record?.abstract || '').split(/\s+/);
    const i = Math.max(0, words.findIndex((x) => /electronic/i.test(x)));
    await page.request.post(`${base}/api/workspace/${projectId}/items`, { data: { type: 'evidence', sourceId: src.id, claim: 'Electronic toys were linked to less parent–infant talk than books.', excerpt: words.slice(i, i + 12).join(' '), kind: 'quote', relation: 'contradicts', questionId: null } });
  }
  const all = projectId ? [...pages, ['project', `/workspace/${projectId}`, async (p) => {
    await p.waitForSelector('.cite', { timeout: 20000 }).catch(() => {});
    await p.locator('.cite').first().click().catch(() => {});
    await p.waitForTimeout(700);
  }, false]] : pages;
  for (const [name, url, prep, clip] of all) {
    await page.goto(base + url, { waitUntil: 'networkidle' }).catch(() => {});
    if (prep) await prep(page);
    await page.waitForTimeout(300);
    const file = path.join(out, `${name}-${w}.png`);
    if (clip) await page.locator(clip).screenshot({ path: file }).catch(() => page.screenshot({ path: file }));
    else await page.screenshot({ path: file, fullPage: !name.startsWith('report') && name !== 'project' });
    console.log('saved', file);
  }
  await ctx.close();
}
if (projectId) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(base + '/login');
  await p.locator('#em').fill(env.E2E_USER_A_EMAIL); await p.locator('#pw').fill(env.E2E_USER_A_PASSWORD);
  await p.getByRole('button', { name: 'Sign in', exact: true }).click();
  await p.waitForURL(/\/workspace/, { timeout: 20000 }).catch(() => {});
  console.log('cleanup', (await p.request.delete(`${base}/api/workspace/${projectId}`)).status());
}
await browser.close();
