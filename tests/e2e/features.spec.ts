import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Paging, Generate content, top products, source map, Ankur and recent searches.
// Every API is a hand-written fixture, so these run offline and the same way each time.

const FETCHED = '2026-12-09T08:00:00.000Z';
const idea = (source: string, text: string, group = 'related', intent = 'informational') => ({ id: `${source}:${text}`, source, text, group, modifier: '', intent });
const sec = (kind: string, ideas: unknown[], extra: Record<string, unknown> = {}) => ({ kind, status: ideas.length ? 'ok' : 'empty', ideas, prompts: [], provider: 'Fixture', method: 'fixture', fetchedAt: FETCHED, locationRequested: 'All India', locationApplied: 'India', ...extra });
const GOOGLE = Array.from({ length: 35 }, (_, i) => idea('google', `socks idea ${String(i + 1).padStart(2, '0')}`, i % 3 ? 'related' : 'questions'));
const SECTIONS: Record<string, unknown> = {
  google: sec('google', GOOGLE),
  youtube: sec('youtube', [idea('youtube', 'socks haul'), idea('youtube', 'how to fold socks', 'questions')]),
  shop: sec('shop', [idea('google_shopping', 'socks for men', 'prepositions', 'transactional')]),
  bing: sec('bing', []), ddg: sec('ddg', []), amazon: sec('amazon', [], { status: 'unavailable', message: 'down' }),
  ai: sec('ai', [], { status: 'ok', prompts: [{ id: 'p1', text: 'Which socks suit India’s humid weather?', angle: 'x', intents: ['informational'], model: 'gemini', modelId: 'f' }] }),
};
const PRODUCTS = {
  status: 'ok', model: 'Gemini', generatedAt: FETCHED,
  products: Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, name: `Cotton Ankle Socks Pack ${i + 1}`, brand: 'Brand ' + i, price: i === 3 ? null : `₹${199 + i * 10}`, store: 'Amazon.in', why: 'Amazon bestseller', link: { label: 'Amazon.in', url: `https://www.amazon.in/s?k=Cotton%20Ankle%20Socks%20Pack%20${i + 1}` }, image: i === 0 ? 'https://img.example/sock.png' : null })),
  sources: [{ title: 'amazon.in', url: 'https://www.amazon.in/' }],
};

const TRENDS = { status: 'ok', geo: 'IN', geoLabel: 'India', fetchedAt: FETCHED,
  points: Array.from({ length: 53 }, (_, i) => ({ t: new Date(Date.UTC(2025, 11, 7) + i * 7 * 864e5).toISOString(), label: `week ${i + 1}`, v: i === 40 ? 100 : 30 + (i % 10), ...(i === 52 ? { partial: true } : {}) })) };

const AMZ_ITEMS = Array.from({ length: 16 }, (_, i) => ({ pos: i + 1, asin: 'B0' + i, title: (i % 3 ? 'Jockey' : 'Bonjour') + ' ankle socks ' + (i + 1), brand: i % 3 ? 'Jockey' : 'Bonjour', sponsored: i === 2,
  price: 199 + i * 20, oldPrice: null, rating: 4.2, reviews: 1000 + i, badges: i === 0 ? ['Best seller'] : [], bought: i < 4 ? 1000 : null, boughtLabel: i < 4 ? '1K+ bought in past month' : '', image: null, link: 'https://www.amazon.in/dp/B0' + i + '/' }));
const AMZ = { status: 'ok', fetchedAt: FETCHED, items: AMZ_ITEMS, read: 'Jockey leads page 1; most socks sit near ₹350.',
  insights: { results: 16, organic: 15, sponsored: 1, adShare: 6, price: { min: 199, median: 349, max: 499, buckets: [{ from: 199, to: 249, count: 3 }, { from: 249, to: 299, count: 3 }, { from: 299, to: 349, count: 2 }, { from: 349, to: 399, count: 3 }, { from: 399, to: 449, count: 2 }, { from: 449, to: 499, count: 3 }] },
    avgRating: 4.2, medianReviews: 1007, bigReviewShare: 100, bestSellers: 1, choice: 0, deals: 0, boughtTotal: 4000, boughtListings: 4,
    brands: [{ name: 'Jockey', count: 10 }, { name: 'Bonjour', count: 5 }], leaderShare: 67, competition: { score: 58, level: 'Medium' } } };

const PAIN = { status: 'ok', fetchedAt: FETCHED, products: [{ title: 'Jockey socks', link: 'https://www.amazon.in/dp/B01/', rating: 4.1, reviews: 900 }],
  topics: [{ topic: 'Durability', negative: 900, total: 2000, share: 45, products: 2 }, { topic: 'Size', negative: 300, total: 1000, share: 30, products: 1 }],
  complaints: Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, text: i === 0 ? 'Holes appeared after two washes, very poor quality' : 'Elastic became loose quickly, sample ' + i, topic: i === 0 ? 'Low rating' : 'Durability', stars: i === 0 ? 1 : null,
    product: 'Jockey socks', productLink: 'https://www.amazon.in/dp/B01/', link: i === 1 ? 'https://www.amazon.in/portal/customer-reviews/srp/-/R1' : null, date: null })) };

const SRC = (publisher: string, snippet: string) => ({ title: publisher + ' report', publisher, url: 'https://www.' + publisher.toLowerCase().replace(/\W/g, '') + '.com/india', snippet });
const MARKET = { status: 'ok', fetchedAt: FETCHED,
  sector: { name: 'Apparel', query: 'apparel',
    primary: { source: SRC('IMARC Group', 'India apparel market size reached USD 105.0 Billion in 2024 and is expected to reach USD 190.0 Billion by 2033, a CAGR of 6.5%.'),
      figures: [{ year: 2024, kind: 'reported', text: 'USD 105.0 Billion', currency: 'USD', value: 105 }, { year: 2033, kind: 'forecast', text: 'USD 190.0 Billion', currency: 'USD', value: 190 }], cagr: { text: '6.5%', value: 6.5 } },
    others: [{ source: SRC('Statista', 'India apparel revenue USD 98 billion in 2025'), figures: [{ year: 2025, kind: 'reported', text: 'USD 98 billion', currency: 'USD', value: 98 }], cagr: null }],
    outlook: [{ text: 'Online sales of apparel in India keep growing faster than stores.', source: SRC('IBEF', 'Online apparel sales in India are growing faster than stores.') }],
    drivers: [{ text: 'Rising incomes in smaller cities lift apparel demand.', source: SRC('IBEF', 'Rising incomes in tier 2 cities lift demand.') }],
    risks: [], questions: [{ q: 'How big is the Indian apparel market?', a: 'About USD 105 billion in 2024.', source: null }] },
  industry: { name: 'Socks', query: 'socks', primary: null, others: [], outlook: [], drivers: [], risks: [], questions: [] } };

async function mock(page: Page) {
  await page.route('**/api/report/market?*', (r) => r.fulfill({ json: MARKET }));
  await page.route('**/api/report/pain-points?*', (r) => r.fulfill({ json: PAIN }));
  await page.route('**/api/report/amazon?*', (r) => r.fulfill({ json: AMZ }));
  await page.route('**/api/report/section?*', (r) => r.fulfill({ json: SECTIONS[new URL(r.request().url()).searchParams.get('kind')!] }));
  await page.route('**/api/wikipedia?*', (r) => r.fulfill({ json: { candidates: [] } }));
  await page.route('https://img.example/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>' }));
  await page.route('**/api/report/trends?*', (r) => r.fulfill({ json: TRENDS }));
  await page.route('**/api/report/products?*', (r) => r.fulfill({ json: PRODUCTS }));
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.length} ${v.nodes.map((n) => n.target.join(" ") + " " + (n.any[0]?.message || "")).join(" | ")}`);

test.beforeEach(async ({ page }) => { await mock(page); });

test('results start at 10, then "View all" pages through them', async ({ page }) => {
  await page.goto('/report?q=socks');
  await expect(page.locator('.rows .row')).toHaveCount(10);
  await page.getByRole('button', { name: 'View all 38 results' }).click();
  await expect(page.locator('.rows .row')).toHaveCount(20);
  await expect(page.locator('.pager')).toContainText('Showing 1–20 of 38');
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.locator('.rows .row')).toHaveCount(18);
  await expect(page.getByRole('button', { name: '2', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.locator('.pager select').selectOption('50');
  await expect(page.locator('.rows .row')).toHaveCount(38);
  // A filter starts again at page one.
  await page.getByPlaceholder('Filter words…').fill('idea 3');
  await expect(page.locator('.rows .row')).toHaveCount(6);
  expect(await serious(page)).toEqual([]);
});

test('Google Trends: 12 months for the keyword, busiest week highlighted, numbers in a table', async ({ page }) => {
  await page.goto('/report?q=socks');
  const box = page.locator('#trends');
  await expect(box.getByRole('heading', { name: 'How interest in “socks” moved' })).toBeVisible();
  await expect(box.locator('.ts1')).toContainText('Busiest week');
  await expect(box.locator('.trendPeak')).toHaveCount(1);
  await expect(box.getByRole('img', { name: /Google Trends for socks/ })).toBeVisible();
  await box.getByText('See the weekly numbers').click();
  await expect(box.locator('tbody tr')).toHaveCount(53);
  await expect(box.locator('tbody tr').last()).toContainText('(so far)');
  expect(await serious(page)).toEqual([]);
});

test('Market size: sector and industry charts before Trends, Deep insights behind a button, no guesses', async ({ page }) => {
  await page.goto('/report?q=socks');
  const box = page.locator('#market');
  await expect(box.getByRole('heading', { name: 'The market behind “socks”' })).toBeVisible();
  const ids = await page.locator('main section[id]').evaluateAll((els) => els.map((e) => e.id));
  expect(ids.indexOf('market')).toBeLessThan(ids.indexOf('trends'));
  await box.scrollIntoViewIfNeeded();
  const sector = box.locator('.mkCard.sector');
  await expect(sector.getByRole('heading', { name: 'Apparel' })).toBeVisible();
  await expect(sector.locator('.mkStats')).toContainText('Forecast 2033');
  await expect(sector.locator('.mkStats')).toContainText('$190 bn');
  await expect(sector.locator('.mkCagr')).toHaveText('6.5%');
  await expect(sector.locator('.mkBig')).toHaveText('$105 bn');
  await expect(sector.getByRole('img', { name: /Apparel market in India: USD 105.0 Billion in 2024, USD 190.0 Billion in 2033 \(forecast\)\. Source: IMARC Group\./ })).toBeVisible();
  await expect(sector.getByRole('link', { name: /IMARC Group/ })).toHaveAttribute('href', 'https://www.imarcgroup.com/india');
  await expect(box.locator('.mkCard.industry .mkNone')).toContainText('No published India market size');
  await expect(box.locator('.mkDeep')).toHaveCount(0);
  const deep = box.getByRole('button', { name: /Deep insights/ });
  await expect(deep).toHaveAttribute('aria-expanded', 'false');
  await deep.click();
  await expect(box.getByRole('button', { name: /Hide deep insights/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(box.locator('.mkDeep').first()).toContainText('Online sales of apparel in India keep growing');
  await expect(box.locator('.mkDeep').first()).toContainText('What drives demand');
  await expect(box.locator('.mkTable')).toContainText('USD 98 billion (2025)');
  await expect(box.getByText('How big is the Indian apparel market?')).toBeVisible();
  expect(await serious(page)).toEqual([]);
});

test('Amazon.in snapshot: gauge, demand, price and brands (no product tiles)', async ({ page }) => {
  await page.goto('/report?q=socks');
  const box = page.locator('#amazon');
  await expect(box.getByRole('heading', { name: 'Who wins “socks” on Amazon.in' })).toBeVisible();
  await box.scrollIntoViewIfNeeded();
  await expect(box.getByRole('img', { name: 'Competition 58 out of 100: Medium' })).toBeVisible();
  await expect(box.locator('.amzBig')).toHaveText('4,000+');
  await expect(box.locator('.amzRangeTxt')).toContainText('Typical ₹349');
  await expect(box.locator('.amzLegend li')).toHaveCount(2);
  await expect(box.locator('.amzShelf li')).toHaveCount(0);
  await expect(box.locator('.amzRead')).toContainText('Jockey leads page 1');
  expect(await serious(page)).toEqual([]);
});

test('Pain points: biggest complaints and top 10 in buyers’ words, highlighted', async ({ page }) => {
  await page.goto('/report?q=socks');
  const box = page.locator('#pain-points');
  await expect(box.getByRole('heading', { name: 'What buyers complain about in “socks”' })).toBeVisible();
  await box.scrollIntoViewIfNeeded();
  await expect(box.locator('.painTopics li')).toHaveCount(2);
  await expect(box.locator('.painTopics li').first()).toContainText('900 complaints · 45% negative');
  await expect(box.locator('.painList li')).toHaveCount(0);
  const more = box.getByRole('button', { name: /View more: top 10 complaints/ });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await expect(box.getByRole('button', { name: /Hide what buyers said/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(box.getByRole('heading', { name: 'Top 10 pain points in buyers’ words' })).toBeVisible();
  await expect(box.locator('.painList li')).toHaveCount(10);
  await expect(box.locator('.painList li').first().locator('mark')).toHaveText(['poor']);
  await expect(box.getByLabel('1 out of 5 stars')).toBeVisible();
  await expect(box.getByRole('link', { name: 'Read the review' })).toHaveAttribute('href', /^https:\/\/www\.amazon\.in\//);
  expect(await serious(page)).toEqual([]);
});

test('Top 10 products: Amazon.in switch loads Amazon results', async ({ page }) => {
  const seen: string[] = [];
  await page.route('**/api/report/products?*', (r) => {
    const amz = new URL(r.request().url()).searchParams.get('store') === 'amazon';
    seen.push(amz ? 'amazon' : 'all');
    return r.fulfill({ json: amz ? { ...PRODUCTS, products: PRODUCTS.products.map((p, i) => ({ ...p, name: 'Amazon ' + p.name, why: 'Best seller · 4.1★', asin: 'B0' + i, pos: i + 1 })),
      page: [...PRODUCTS.products.map((p, i) => ({ pos: i + 1, asin: 'B0' + i, title: 'Amazon ' + p.name, sponsored: false })), { pos: 14, asin: 'BX', title: 'Puma ankle socks', sponsored: false }] } : PRODUCTS });
  });
  await page.goto('/report?q=socks');
  const box = page.locator('#products');
  await expect(box.locator('.prod').first()).toContainText('Cotton Ankle Socks Pack 1');
  await box.getByRole('button', { name: 'Amazon.in' }).click();
  await expect(box.getByRole('button', { name: 'Amazon.in' })).toHaveAttribute('aria-pressed', 'true');
  await expect(box.locator('.prod').first()).toContainText('Amazon Cotton Ankle Socks Pack 1');
  await expect(box).toContainText('Top results on Amazon.in');
  await expect(box.locator('.prod')).toHaveCount(10);
  const finder = box.getByLabel('Find your product’s rank on Amazon.in');
  await finder.fill('B03');
  await expect(box.locator('.rankFind p')).toHaveText('Found at #4 of 11 on Amazon.in page 1.');
  await expect(box.locator('.prod.hit')).toHaveCount(1);
  await finder.fill('puma');
  await expect(box.locator('.rankFind p')).toHaveText('Found at #14 of 11 on Amazon.in page 1, outside the top 10 below.');
  await finder.fill('nike');
  await expect(box.locator('.rankFind p')).toContainText('Not on Amazon.in page 1');
  expect(seen).toContain('amazon');
  expect(seen).toContain('all');
  expect(await serious(page)).toEqual([]);
});

test('Generate content writes a researched draft with sources and tables', async ({ page }) => {
  await page.route('**/api/studio/draft', async (r) => {
    const b = r.request().postDataJSON();
    expect(b).toMatchObject({ question: 'socks idea 01', topic: 'socks', format: 'Product description', audience: 'college students' });
    await r.fulfill({ json: { draft: { title: 'Best socks for college', metaDescription: 'm', slug: 'best-socks', outline: [], markdown: 'Direct answer.\n\n| Type | Price |\n|---|---|\n| Cotton | about ₹200 |', faq: [{ q: 'Q?', a: 'A.' }], sources: [{ title: 'Store page', url: 'https://example.in/a' }], researched: true, model: 'Gemini' }, remaining: 2 } });
  });
  await page.goto('/report?q=socks');
  await page.getByRole('button', { name: 'Generate content for socks idea 01' }).click();
  const dlg = page.getByRole('dialog', { name: 'Generate content' });
  await dlg.getByLabel('Format').selectOption('Product description');
  await dlg.getByLabel(/Who is it for/).fill('college students');
  await dlg.getByRole('button', { name: 'Write draft' }).click();
  await expect(dlg.getByText('Researched on the web · 1 sources')).toBeVisible();
  await expect(dlg.locator('article table td').first()).toHaveText('Cotton');
  await expect(dlg.getByRole('link', { name: /Store page/ })).toHaveAttribute('href', 'https://example.in/a');
  await expect(dlg.getByRole('button', { name: 'Copy HTML' })).toBeVisible();
  expect(await serious(page)).toEqual([]);
});

test('top 10 products: shown automatically, ranked cards that link to the store', async ({ page }) => {
  await page.goto('/report?q=socks');
  const box = page.locator('#products');
  await expect(box.getByRole('heading', { name: 'Top 10 products in India' })).toBeVisible();
  await expect(box.locator('.prod')).toHaveCount(10);
  await expect(box.locator('.prod').first()).toContainText('₹199');
  await expect(box.locator('.prod').first().locator('img')).toHaveAttribute('src', 'https://img.example/sock.png');
  await expect(box.locator('.prod').nth(1).locator('img')).toHaveCount(0);
  await expect(box.locator('.prod').nth(3)).toContainText('See today’s price');
  await expect(box.getByRole('link', { name: /Cotton Ankle Socks Pack 1 \(Amazon\.in/ })).toHaveAttribute('href', /amazon\.in\/s\?k=/);
  await expect(box).not.toContainText('web search');
  await expect(box.locator('.prodSrc')).toHaveCount(0);
  expect(await serious(page)).toEqual([]);
});

test('keyword map: always on the page, groups in the middle, suggestions around, a keyboard list underneath', async ({ page }) => {
  await page.goto('/report?q=socks');
  await expect(page.getByRole('heading', { name: 'Keyword map' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Where this data comes from' })).toHaveCount(0);
  await expect(page.locator('.sunSeg')).toHaveCount(12 + 2 + 1 + 1);
  await page.locator('.sunList summary', { hasText: 'Video & social' }).click();
  await page.getByRole('button', { name: 'how to fold socks' }).click();
  await expect(page.getByRole('dialog', { name: 'how to fold socks' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.sunList summary', { hasText: 'Shopping' }).click();
  await page.getByRole('button', { name: 'Open all 1 in the Shopping tab' }).click();
  await expect(page.getByRole('tab', { name: /Shopping/ })).toHaveAttribute('aria-selected', 'true');
  expect(await serious(page)).toEqual([]);
});

test('Ankur answers with the report as context, and says it is AI', async ({ page }) => {
  let sent: { messages: { role: string; text: string }[]; context: { topic: string; suggestions: string[] } } | null = null;
  await page.route('**/api/assistant', async (r) => { sent = r.request().postDataJSON(); await r.fulfill({ json: { answer: 'Start with **socks idea 01**.', sources: [], model: 'Gemini' } }); });
  await page.goto('/report?q=socks');
  await expect(page.locator('.rows .row')).toHaveCount(10);
  await page.getByRole('button', { name: 'Ask Ankur' }).click();
  const panel = page.getByRole('dialog', { name: 'Ankur' });
  await expect(panel).toContainText('talking about “socks”');
  await expect(panel.getByLabel('Your question for Ankur')).toBeFocused();
  await panel.getByLabel('Your question for Ankur').fill('What should I write first?');
  await panel.getByLabel('Your question for Ankur').press('Enter');
  await expect(panel.locator('.ankMsg.bot strong')).toHaveText('socks idea 01');
  expect(sent!.context.topic).toBe('socks');
  expect(sent!.context.suggestions).toContain('socks idea 01');
  await expect(panel).toContainText('Answers are written by AI');
  expect(await serious(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.getByRole('button', { name: 'Ask Ankur' })).toBeFocused();
});

test('recent searches: remembered on the home page, Update asks for live data', async ({ page }) => {
  await page.goto('/report?q=socks&region=Mumbai');
  await expect(page.locator('.rows .row')).toHaveCount(10);
  await page.goto('/');
  const table = page.getByRole('region', { name: 'Recent searches', exact: true });
  await expect(table.getByRole('link', { name: 'socks', exact: true })).toHaveAttribute('href', '/report?q=socks&region=Mumbai');
  await expect(table).toContainText('EN-IN');
  const fresh: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/api/report/section')) fresh.push(new URL(r.url()).searchParams.get('fresh') || ''); });
  expect(await serious(page)).toEqual([]);
  await table.getByRole('link', { name: 'Update socks with live data' }).click();
  await expect(page).toHaveURL(/\/report\?q=socks&region=Mumbai$/);
  await expect.poll(() => fresh.length).toBeGreaterThan(5);
  expect(fresh.every((f) => f === '1')).toBe(true);
  await page.goto('/');
  await page.getByRole('button', { name: 'More actions for socks' }).click();
  await page.getByRole('button', { name: 'Remove from this list' }).click();
  await expect(page.getByRole('heading', { name: 'Your recent searches' })).toHaveCount(0);
});
