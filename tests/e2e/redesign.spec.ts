import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Interaction checks for the report workbench and the Wikipedia chart. The section and Wikipedia
// APIs are replaced with small hand-written fixtures (test data only, never shown to users), so
// these run without network access and always see the same states, including Amazon India failing.

const FETCHED = '2026-12-08T08:00:00.000Z';
const idea = (source: string, text: string, group: string, modifier = '', intent = 'informational') => ({ id: `${source}:${text}`, source, text, group, modifier, intent });
const section = (kind: string, ideas: unknown[], extra: Record<string, unknown> = {}) => ({
  kind, status: ideas.length ? 'ok' : 'empty', ideas, prompts: [], provider: 'Fixture', method: 'test fixture', fetchedAt: FETCHED, locationRequested: 'All India', locationApplied: 'India', ...extra,
});
const SECTIONS: Record<string, unknown> = {
  google: section('google', [
    idea('google', 'how to clean baby toys', 'questions', 'how'),
    idea('google', 'which toys are best for 3 year olds', 'questions', 'which'),
    idea('google', 'toys for kids', 'prepositions', 'for', 'commercial'),
    idea('google', 'toys vs books for toddlers', 'comparisons', 'vs'),
    idea('google', 'बच्चों के लिए सबसे अच्छे शैक्षिक खिलौने कौन से हैं और कहाँ से खरीदें', 'questions', 'kaun'),
  ]),
  youtube: section('youtube', [idea('youtube', 'toys unboxing', 'related'), idea('youtube', 'how to make toys at home', 'questions', 'how')]),
  shop: section('shop', [idea('google_shopping', 'toys for 1 year old', 'prepositions', 'for', 'transactional')]),
  bing: section('bing', [idea('bing', 'toys a to z', 'alphabet', 'a')]),
  ddg: section('ddg', [idea('duckduckgo', 'toys near me', 'related', '', 'navigational')]),
  amazon: section('amazon', [], { status: 'unavailable', message: 'Amazon India suggestions are temporarily unavailable.', provider: null, method: null, locationApplied: null }),
  ai: section('ai', [], { status: 'ok', prompts: [{ id: 'p1', text: 'What should parents in India look for in safe toys?', angle: 'Parent', intents: ['informational'], model: 'gemini', modelId: 'fixture' }] }),
};

function series(days: number) {
  const end = new Date(Date.UTC(2026, 11, 7));
  const points = Array.from({ length: days }, (_, i) => {
    const d = new Date(end); d.setUTCDate(end.getUTCDate() - (days - 1 - i));
    return { date: d.toISOString().slice(0, 10), views: i === days - 5 ? null : 200 + (i % 7) * 10 };
  });
  return {
    article: { title: 'Toy', description: 'Object for play', url: 'https://en.wikipedia.org/wiki/Toy', pageId: 1, project: 'en.wikipedia' },
    access: 'all-access', agent: 'user', granularity: 'daily', start: points[0].date, end: points[points.length - 1].date,
    points, missingDays: 1, total: points.reduce((a, p) => a + (p.views ?? 0), 0), source: 'Wikimedia pageviews API (fixture)', retrievedAt: '2026-12-08T09:00:00.000Z',
  };
}

async function mockApis(page: Page) {
  await page.route('**/api/report/section?*', (r) => {
    const kind = new URL(r.request().url()).searchParams.get('kind')!;
    return r.fulfill({ json: SECTIONS[kind] });
  });
  await page.route('**/api/wikipedia?*', (r) => {
    const u = new URL(r.request().url());
    if (u.searchParams.get('q')) return r.fulfill({ json: { candidates: [{ title: 'Toy', description: 'Object for play', url: 'https://en.wikipedia.org/wiki/Toy', pageId: 1, project: 'en.wikipedia' }] } });
    return r.fulfill({ json: series(Number(u.searchParams.get('days') || 90)) });
  });
}

const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.length}`);

test.beforeEach(async ({ page }) => { await mockApis(page); });

test('report: tabs, Amazon unavailable, filters, views and the detail panel', async ({ page, isMobile }) => {
  await page.goto('/report?q=toys');
  await expect(page.getByRole('tab', { name: /^All suggestions/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: /^All suggestions/ })).toContainText('10');

  // Amazon failing leaves every other source usable, with a retry scoped to Amazon.
  await expect(page.getByRole('status').filter({ hasText: 'Amazon India is temporarily unavailable.' })).toContainText('Google, YouTube, Google Shopping, Bing and DuckDuckGo suggestions are ready.');
  await expect(page.locator('.barRow.off')).toContainText('Amazon India');
  await expect(page.locator('.barRow.off .barFill')).toHaveCount(0);

  // Tabs follow the ARIA pattern: arrow keys move and select.
  await page.getByRole('tab', { name: /^All suggestions/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: /^Web/ })).toBeFocused();
  await expect(page.getByRole('tab', { name: /^Web/ })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: /^Shopping/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('status').filter({ hasText: 'Amazon India is temporarily unavailable.' })).toContainText('Google Shopping suggestions are ready.');
  await expect(page.locator('.rows .row')).toHaveCount(1);
  await page.getByRole('tab', { name: /^All suggestions/ }).click();

  // A filter (in the sheet on phones) applies to the list.
  if (isMobile) {
    await page.getByRole('button', { name: /^Filters/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    await sheet.getByRole('button', { name: 'Questions' }).click();
    await sheet.getByRole('button', { name: /^Show \d+ suggestions/ }).click();
    await expect(sheet).toBeHidden();
  } else {
    await page.getByRole('group', { name: 'Kind of suggestion' }).getByRole('button', { name: 'Questions' }).click();
  }
  await expect(page.locator('.rows .row')).toHaveCount(4);

  // Long Hindi label wraps inside the row instead of overflowing.
  const hindi = page.getByRole('button', { name: /^बच्चों के लिए/ });
  await expect(hindi).toBeVisible();
  const box = await hindi.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual((page.viewportSize()!.width) + 1);

  // Open a result: panel shows source, date and scope; Escape returns focus to the row.
  const row = page.getByRole('button', { name: 'how to clean baby toys', exact: true });
  await row.click();
  const panel = page.getByRole('dialog', { name: 'how to clean baby toys' });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Google autocomplete');
  await expect(panel).toContainText('8 Dec 2026');
  await expect(panel.getByRole('link', { name: 'Find evidence' })).toHaveAttribute('href', '/sources?q=how%20to%20clean%20baby%20toys');
  await expect(panel.getByRole('button', { name: 'Save to project' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close details' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(row).toBeFocused();

  // Switching views keeps the filter and the selected row.
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  await expect(page.locator('.ideaTable tbody tr')).toHaveCount(4);
  await expect(page.locator('.ideaTable tr.sel')).toContainText('how to clean baby toys');
  await page.getByRole('button', { name: 'Topic wheel', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Questions/ }).last()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Comparisons/ }).last().click();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(page.locator('.rows .row')).toHaveCount(1);
  await expect(page).toHaveURL(/type=comparisons/);
  expect(await serious(page)).toEqual([]);
});

test('Wikipedia chart: keyboard and pointer read the same values as the table; gaps stay gaps', async ({ page }) => {
  await page.goto('/report?q=toys');
  await page.getByRole('radio', { name: /^Toy/ }).check();
  const chart = page.getByRole('application', { name: /daily article views of Toy/ });
  await expect(chart).toBeVisible();
  await expect(page.locator('.wikiChart .axisT')).toHaveText('Daily article views');
  // The line breaks at the missing day: the path has two segments.
  expect(((await page.locator('.lnMain').getAttribute('d')) || '').match(/M/g)?.length).toBe(2);

  await chart.focus();
  await page.keyboard.press('End');
  await expect(page.locator('.tip')).toContainText('7 Dec 2026');
  await expect(page.locator('.tip')).toContainText('views');
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.tip')).toContainText('3 Dec 2026');
  await expect(page.locator('.tip')).toContainText('No data');
  await expect(page.locator('p[role=status]').filter({ hasText: '3 Dec 2026: no data' })).toHaveCount(1);

  await page.getByRole('button', { name: 'View data table' }).click();
  const tipDay = page.locator('.wikiTable tr', { hasText: '3 Dec 2026' });
  await expect(tipDay).toContainText('no data');
  await expect(tipDay).toHaveClass(/sel/);

  // Tap/hover reads a point too.
  const b = (await chart.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.6, b.y + b.height / 2);
  await expect(page.locator('.tip')).toContainText(/\d{1,2} (Oct|Nov) 2026\s*\d+ views/);

  // Compare with the previous period draws a dashed second series and a legend entry.
  await page.getByRole('checkbox', { name: /Compare with the previous 90 days/ }).check();
  await expect(page.locator('.lnPrior')).toHaveCount(1);
  await expect(page.locator('.legend')).toContainText('Comparable prior period');
  expect(await serious(page)).toEqual([]);
});

test('reduced motion: panels and tabs still change state without movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/report?q=toys');
  await page.getByRole('button', { name: 'toys for kids', exact: true }).click();
  const panel = page.locator('.panel');
  await expect(panel).toBeVisible();
  const dur = await panel.evaluate((el) => parseFloat(getComputedStyle(el).animationDuration));
  expect(dur).toBeLessThanOrEqual(0.001);
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: /^Video/ }).click();
  await expect(page.getByRole('tab', { name: /^Video/ })).toHaveAttribute('aria-selected', 'true');
});

test('home: examples run a search, and both paths are clear', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'second hand books' }).click();
  await expect(page).toHaveURL(/\/report\?q=second\+hand\+books|\/report\?q=second%20hand%20books/);
  await page.goto('/');
  await page.getByRole('radio', { name: /Find academic sources/ }).check();
  await page.getByRole('button', { name: 'Do electronic toys improve preschool learning?' }).click();
  await expect(page).toHaveURL(/\/sources\?q=Do%20electronic/);
});

test('tablet width: home, report with panel and sources have no serious axe violations', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/');
  expect(await serious(page)).toEqual([]);
  await page.goto('/report?q=toys');
  await page.getByRole('button', { name: 'toys for kids', exact: true }).click();
  await expect(page.locator('.panel')).toBeVisible();
  expect(await serious(page)).toEqual([]);
  await page.goto('/sources');
  expect(await serious(page)).toEqual([]);
});

test('zoom and reflow: report has no horizontal scroll at 320 px wide', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/report?q=toys');
  await expect(page.getByRole('button', { name: 'toys for kids', exact: true })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test.describe('website analysis', () => {
  const FOUND = { site: { url: 'https://example.in/', title: 'Example Toys — wooden toys made in India', description: 'Handmade wooden toys and puzzles.' }, topics: ['wooden toys', 'puzzles for kids', 'खिलौने'], method: 'text', remaining: 4 };

  test('topics open the report with the chosen place; axe at each width', async ({ page }) => {
    await page.route('**/api/site-topics', (r) => r.fulfill({ json: FOUND }));
    await page.goto('/?mode=site');
    await expect(page.getByRole('heading', { level: 1, name: 'What is a website about?' })).toBeVisible();
    for (const w of [360, 768, 1366]) {
      await page.setViewportSize({ width: w, height: 900 });
      expect(await serious(page), `empty form at ${w}`).toEqual([]);
    }
    await page.getByLabel('Place for the reports').selectOption('Mumbai');
    await page.getByLabel('Website address').fill('example.in');
    await page.getByLabel('Website address').press('Enter');
    await expect(page.getByRole('heading', { level: 2, name: /Example Toys/ })).toBeFocused();
    await expect(page.getByText('Topics taken from the page’s title, description and headings.')).toBeVisible();
    await expect(page.locator('.siteCard').getByText('AI-generated')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /wooden toys/ }).first()).toHaveAttribute('href', '/report?q=wooden+toys&region=Mumbai');
    await expect(page.getByRole('link', { name: 'Sources on puzzles for kids' })).toHaveAttribute('href', '/sources?q=puzzles%20for%20kids');
    for (const w of [360, 768, 1366]) {
      await page.setViewportSize({ width: w, height: 900 });
      expect(await serious(page), `results at ${w}`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    }
    await page.getByRole('link', { name: /wooden toys/ }).first().click();
    await expect(page).toHaveURL(/\/report\?q=wooden\+toys&region=Mumbai/);
  });

  test('errors are explained, with a sign-in link when the free limit is used', async ({ page }) => {
    await page.route('**/api/site-topics', (r) => r.fulfill({ status: 429, json: { error: 'You have used today’s free website checks. Sign in for more.', limit: true, plan: 'anon' } }));
    await page.goto('/?mode=site');
    await page.getByRole('button', { name: 'Analyse' }).click();
    await expect(page.locator('.siteCard[role=alert]')).toContainText('Type a website address first.');
    await expect(page.getByLabel('Website address')).toBeFocused();
    await page.getByLabel('Website address').fill('example.in');
    await page.getByRole('button', { name: 'Analyse' }).click();
    const alert = page.locator('.siteCard[role=alert]');
    await expect(alert).toContainText('free website checks');
    await expect(alert.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(await serious(page)).toEqual([]);
  });
});
