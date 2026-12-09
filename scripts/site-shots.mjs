// Screenshots of the website-analysis page at phone, tablet and desktop widths, after reading one public page.
// Usage: node scripts/site-shots.mjs <outDir> [baseUrl]. No sign-in.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const out = process.argv[2] || 'docs/redesign/after';
const base = process.argv[3] || 'http://localhost:3073';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const [w, h] of [[360, 780], [768, 1024], [1440, 900]]) {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  await page.goto(base + '/?mode=site', { waitUntil: 'networkidle' });
  await page.screenshot({ path: path.join(out, `site-${w}.png`) });
  const field = page.locator('#site');
  await field.fill('en.wikipedia.org/wiki/Toy');
  await field.press('Enter');
  await page.waitForSelector('.siteCard h2, .chips button', { timeout: 40000 }).catch(() => {});
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(out, `site-result-${w}.png`), fullPage: true });
  console.log('saved', w);
}
await browser.close();
