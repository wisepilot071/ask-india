import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const seriousViolations = async (page: import('@playwright/test').Page) => {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.length} node(s)`);
};

test('home starts empty: no invented example report', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('What are you researching?');
  await expect(page.getByLabel('Three ways into your research')).toBeVisible();
  await expect(page.locator('#results')).toContainText('Search a topic to see what India asks');
  // The old build showed "laptop for students" example data with volumes on first load.
  await expect(page.getByText('laptop for students')).toHaveCount(0);
  await expect(page.getByText(/Example data/i)).toHaveCount(0);
});

test('a real search with no provider says so and shows no made-up data', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Topic or keyword').fill('toys');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const card = page.getByRole('heading', { name: 'No search questions for “toys” yet' });
  await expect(card).toBeVisible();
  await expect(page.getByText('Khojbin does not show made-up searches in their place.')).toBeVisible();
  await expect(page.locator('.stats')).toHaveCount(0);
  await expect(page.locator('#kb-sunburst')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Find published sources on “toys”' })).toHaveAttribute('href', '/sources?q=toys');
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
  await expect(page.locator('#limits')).toContainText('Khojbin is free');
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

test('home and sources pages have no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  expect(await seriousViolations(page)).toEqual([]);
  await page.goto('/sources');
  expect(await seriousViolations(page)).toEqual([]);
});
