import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const seriousViolations = async (page: import('@playwright/test').Page) => {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.length} node(s)`);
};

test('home starts empty: one search box, no invented example report', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('See what India asks about any topic');
  await expect(page.getByRole('search')).toBeVisible();
  // The old build showed "laptop for students" example data with volumes on first load.
  await expect(page.getByText('laptop for students')).toHaveCount(0);
  await expect(page.getByText(/Example data/i)).toHaveCount(0);
});

test('a report with no providers says so per source and shows no made-up numbers', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Topic or keyword').fill('toys');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/\/report\?q=toys/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('toys');
  await expect(page.getByRole('heading', { name: 'No live data for this search right now' })).toBeVisible();
  // Every metric is a dash, and every tab count is zero.
  await expect(page.locator('.kpis4 .kv')).toHaveText(['–', '–', '–', '–']);
  for (const name of ['All', 'AI Models', 'Search Engines', 'Social Media', 'Shopping']) {
    await expect(page.getByRole('tab', { name: new RegExp('^' + name) })).toContainText('0');
  }
  await expect(page.locator('.prov')).toContainText('Google — not connected');
  await expect(page.locator('.prods')).toHaveCount(0);
  await expect(page.locator('.rows .row')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Search published sources instead' })).toHaveAttribute('href', '/sources?q=toys');
});

test('old topic links open the report', async ({ page }) => {
  await page.goto('/?q=toys&region=Pune');
  await expect(page).toHaveURL(/\/report\?q=toys&region=Pune/);
});

test('report section API reports not connected instead of inventing rows', async ({ request }) => {
  for (const kind of ['google', 'serp', 'ai']) {
    const r = await request.get(`/api/report/section?kind=${kind}&q=toys`);
    expect(r.ok()).toBeTruthy();
    const j = await r.json();
    expect(j.status).toBe('not_connected');
    expect(j.ideas).toEqual([]);
    expect(j.products).toEqual([]);
    expect(j.prompts).toEqual([]);
  }
  expect((await request.get('/api/report/section?kind=nope&q=toys')).status()).toBe(400);
});

test('search API refuses with 503 instead of returning example data', async ({ request }) => {
  const r = await request.post('/api/search', { data: { keyword: 'toys', region: 'All India', lang: 'English', source: 'Google' } });
  expect(r.status()).toBe(503);
  const j = await r.json();
  expect(j.unavailable).toBe(true);
  expect(j.data).toBeUndefined();
});

test('no commercial UI: pricing redirects to fair-use limits, no upgrade links', async ({ page }) => {
  const res = await page.goto('/pricing');
  expect(new URL(page.url()).pathname).toBe('/help');
  expect(res?.ok()).toBeTruthy();
  await expect(page.locator('#limits')).toContainText('AskIndia is free');
  for (const path of ['/', '/features', '/features/alerts', '/for/students', '/terms', '/help']) {
    await page.goto(path);
    await expect(page.getByRole('link', { name: /pricing|see plans|upgrade/i })).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(/₹\s?\d+\s*(a|per)\s*month|lifetime plan|Razorpay/i);
  }
  const order = await page.request.post('/api/razorpay/order', { data: {} });
  expect(order.status()).toBe(404);
});

test('brand index page does not show invented data for an unresearched brand', async ({ page }) => {
  await page.goto('/research');
  await page.locator('a[href^="/research/collections/"]').first().click();
  await page.locator('a[href^="/research/on/"]').first().click();
  await expect(page.getByText('This brand hasn’t been researched yet.')).toBeVisible();
  await expect(page.locator('.stats')).toHaveCount(0);
});

test('home, report and sources pages have no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  expect(await seriousViolations(page)).toEqual([]);
  await page.goto('/report?q=toys');
  await expect(page.locator('.prov')).toContainText('not connected');
  expect(await seriousViolations(page)).toEqual([]);
  await page.goto('/sources');
  expect(await seriousViolations(page)).toEqual([]);
});
