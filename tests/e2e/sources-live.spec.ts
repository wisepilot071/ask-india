import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// @live: these call the real OpenAlex and Crossref APIs. Skip with E2E_OFFLINE=1.
test.skip(!!process.env.E2E_OFFLINE, 'offline run');

test('@live topic search returns real OpenAlex works with access and provenance', async ({ page }) => {
  await page.goto('/sources?q=toy%20industry%20india');
  await expect(page.getByLabel('Topic or research question')).toHaveValue('toy industry india');
  const cards = page.locator('.srcCard');
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThan(3);
  await expect(page.locator('.srcStatus')).toContainText(/works matched/);
  // Every card says where it came from and what access is known.
  const first = cards.first();
  await expect(first.locator('.srcProv')).toContainText(/Record from OpenAlex W\d+/);
  await expect(first.locator('.srcBadges')).toContainText(/Open copy listed|Abstract only|Details only/);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
});

test('@live filters live in the address and survive back/forward', async ({ page }) => {
  await page.goto('/sources?q=second%20hand%20books');
  await expect(page.locator('.srcCard').first()).toBeVisible();
  await page.getByLabel('Only works with an open copy listed').check();
  await page.getByLabel('From year').fill('2015');
  await page.getByRole('button', { name: 'Search sources' }).click();
  await expect(page).toHaveURL(/from=2015/);
  await expect(page).toHaveURL(/oa=1/);
  await expect(page.locator('.srcCard').first()).toBeVisible();
  for (const b of await page.locator('.srcBadges').all()) await expect(b).toContainText('Open copy listed');
  await page.goBack();
  await expect(page.getByLabel('Only works with an open copy listed')).not.toBeChecked();
  await page.goForward();
  await expect(page.getByLabel('Only works with an open copy listed')).toBeChecked();
});

test('@live DOI lookup marks a retracted paper and lists the notice', async ({ page }) => {
  await page.goto('/sources?doi=10.1016%2FS0140-6736(97)11096-0');
  const card = page.locator('.doiResult .srcCard');
  await expect(card).toBeVisible();
  await expect(card.locator('.sbadge.bad', { hasText: 'Retracted' })).toBeVisible();
  await expect(card.locator('.srcUpdates')).toContainText('Retraction on 2010-02-06');
  await expect(card.locator('.srcProv')).toContainText('Record from Crossref');
});

test('@live selected works export as BibTeX with provenance', async ({ page }) => {
  await page.goto('/sources?q=toy%20industry%20india');
  await page.locator('.srcCard input[type=checkbox]').first().check();
  await expect(page.getByRole('region', { name: 'Selected sources' })).toContainText('1 selected');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export BibTeX' }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^askindia-sources-\d{4}-\d{2}-\d{2}\.bib$/);
  const text = await (await dl.createReadStream()).toArray().then((c) => Buffer.concat(c as Buffer[]).toString('utf8'));
  expect(text).toMatch(/^@\w+\{/);
  expect(text).toContain('Record from OpenAlex');
});

test('@live a bad DOI gets a clear message, not a fake record', async ({ page }) => {
  await page.goto('/sources');
  await page.getByText('Look up a DOI', { exact: true }).click();
  await page.getByLabel('DOI or doi.org link').fill('not-a-doi');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.doiBox .err')).toContainText('That is not a DOI');
  const r = await page.request.get('/api/sources/doi?doi=10.9999/khojbin-does-not-exist-12345');
  expect(r.status()).toBe(404);
});

test('@live Wikipedia: topic lists candidate articles, a chosen article returns a dated daily series', async ({ request }) => {
  const c = await request.get('/api/wikipedia?q=toys&ed=en');
  expect(c.ok()).toBeTruthy();
  const cj = await c.json();
  expect(cj.candidates.map((x: { title: string }) => x.title)).toContain('Toy');
  const r = await request.get('/api/wikipedia?title=Toy&ed=en&days=30');
  expect(r.ok()).toBeTruthy();
  const s = await r.json();
  expect(s.article.title).toBe('Toy');
  expect(s.article.project).toBe('en.wikipedia');
  expect(s.agent).toBe('user');
  expect(s.points).toHaveLength(30);
  expect(s.points.filter((p: { views: number | null }) => typeof p.views === 'number').length).toBeGreaterThan(20);
  // A redirect resolves to the canonical article; a missing article is a clear 404, not an empty chart.
  expect((await (await request.get('/api/wikipedia?title=Toys&ed=en&days=7')).json()).article.title).toBe('Toy');
  expect((await request.get('/api/wikipedia?title=Zzqx%20no%20such%20article%2012345&ed=en')).status()).toBe(404);
});
