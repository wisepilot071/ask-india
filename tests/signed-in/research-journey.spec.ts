import fs from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Owner journey: question → academic source → checked evidence → reload → export; then a second
// account is refused. Uses two dedicated test accounts and a real DOI (Sosa 2016, toy type and
// parent–infant talk). The project is deleted at the end.
const A = { email: process.env.E2E_USER_A_EMAIL || '', password: process.env.E2E_USER_A_PASSWORD || '' };
const B = { email: process.env.E2E_USER_B_EMAIL || '', password: process.env.E2E_USER_B_PASSWORD || '' };
const QUESTION = 'Do electronic toys improve preschool learning?';
const DOI = '10.1001/jamapediatrics.2015.3753';

test.skip(!A.email || !A.password || !B.email || !B.password, 'Test accounts are not configured.');

async function signIn(browser: Browser, who: typeof A): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/login?next=/workspace');
  await page.getByLabel('Email').fill(who.email);
  await page.getByLabel('Password').fill(who.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole('heading', { name: 'Start a project' })).toBeVisible();
  return page;
}

const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id);

test('student journey: project, source, checked evidence, reload, export; another account is refused', async ({ browser }) => {
  const a = await signIn(browser, A);
  const title = `E2E toys ${Date.now()}`;

  // 1. Project with the research question.
  await a.getByLabel('Project name').fill(title);
  await a.getByLabel(/Research question/).fill(QUESTION);
  await a.getByRole('button', { name: 'Create project' }).click();
  await expect(a.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(a.locator('.wsQCard').getByText(QUESTION)).toBeVisible();
  const projectUrl = a.url();
  const projectId = projectUrl.split('/workspace/')[1];
  expect(await serious(a)).toEqual([]);

  // 2. Save a real source from DOI lookup into this project (the server refetches the record).
  await a.goto(`/sources?doi=${encodeURIComponent(DOI)}`);
  const card = a.locator('.doiResult');
  await expect(card.getByRole('heading', { level: 2 })).toBeVisible();
  await card.getByRole('button', { name: 'Save to project' }).click();
  await card.getByRole('dialog', { name: 'Choose a project' }).getByRole('button', { name: title, exact: true }).click();
  await expect(card.getByRole('status').filter({ hasText: `Saved to “${title}”` })).toBeVisible();

  // 3. Evidence: an excerpt that is not in the abstract is refused; an exact one is saved.
  await a.goto(projectUrl);
  await expect(a.getByRole('heading', { name: /Sources/ })).toContainText('1');
  await a.getByText(/^Abstract \(from/).click();
  const abstract = (await a.locator('.wsAbs').innerText()).replace(/\s+/g, ' ').trim();
  const words = abstract.split(' ');
  const start = Math.max(0, words.findIndex((w) => /electronic/i.test(w)));
  const excerpt = words.slice(start, start + 10).join(' ');
  expect(excerpt.length).toBeGreaterThan(20);

  await a.getByRole('button', { name: 'Add evidence' }).click();
  const form = a.locator('form.wsEv');
  await form.getByLabel('The point this backs up').fill('Electronic toys were linked to less parent–infant talk than books or traditional toys.');
  await form.getByLabel('Relation').selectOption('contradicts');
  await form.getByRole('textbox', { name: /Exact words from the abstract/ }).fill('electronic toys greatly improved every child\'s vocabulary and reading');
  await form.getByRole('button', { name: 'Save evidence' }).click();
  await expect(form.getByRole('alert')).toContainText(/abstract/i);

  await form.getByRole('textbox', { name: /Exact words from the abstract/ }).fill(excerpt);
  await form.getByRole('button', { name: 'Save evidence' }).click();
  const ev = a.locator('section[aria-labelledby="eh"]');
  await expect(ev.getByRole('heading')).toContainText('1');
  await expect(ev.getByText('checked word for word')).toBeVisible();

  // A note, so the brief has something under Notes.
  await a.getByLabel('New note').fill('Compare with studies of book reading at age 3–5.');
  await a.getByRole('button', { name: 'Add note' }).click();
  await expect(a.locator('section[aria-labelledby="nh"]').getByRole('heading')).toContainText('1');

  // 4. Reload: everything is still there (stored, not in page memory).
  await a.reload();
  await expect(a.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(ev.getByRole('heading')).toContainText('1');
  await expect(ev.locator('blockquote')).toContainText(excerpt.slice(0, 30));

  // 5. Export the brief and check provenance and the reference.
  const [dl] = await Promise.all([a.waitForEvent('download'), a.getByRole('button', { name: 'Brief with references (.md)' }).click()]);
  const md = fs.readFileSync((await dl.path())!, 'utf8');
  expect(md).toContain(`# ${title}`);
  expect(md).toContain(QUESTION);
  expect(md).toContain('### Contradicts');
  expect(md).toContain('## References');
  expect(md.toLowerCase()).toContain(`https://doi.org/${DOI}`);
  const [bib] = await Promise.all([a.waitForEvent('download'), a.getByRole('button', { name: 'Bibliography (BibTeX)' }).click()]);
  expect(fs.readFileSync((await bib.path())!, 'utf8').toLowerCase()).toContain(DOI);

  // 6. A second signed-in account cannot see or change the project.
  const b = await signIn(browser, B);
  await expect(b.getByText(title)).toHaveCount(0);
  expect((await b.request.get(`/api/workspace/${projectId}`)).status()).toBe(404);
  expect((await b.request.post(`/api/workspace/${projectId}/items`, { data: { type: 'note', body: 'intruder' } })).status()).toBe(404);
  expect((await b.request.patch(`/api/workspace/${projectId}`, { data: { title: 'taken over' } })).status()).toBeGreaterThanOrEqual(403);
  expect((await b.request.delete(`/api/workspace/${projectId}`)).status()).toBeGreaterThanOrEqual(403);
  await b.goto(`/workspace/${projectId}`);
  await expect(b.getByRole('alert')).toBeVisible();
  await expect(b.getByRole('heading', { level: 1, name: title })).toHaveCount(0);

  // The owner's project is untouched by those attempts.
  await a.reload();
  await expect(a.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(a.locator('section[aria-labelledby="nh"]').getByRole('heading')).toContainText('1');

  // 7. Clean up.
  await a.getByRole('button', { name: 'Delete project' }).click();
  await a.getByRole('button', { name: 'Delete for good' }).click();
  await expect(a).toHaveURL(/\/workspace$/);
  expect((await a.request.get(`/api/workspace/${projectId}`)).status()).toBe(404);
});
