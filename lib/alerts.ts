import 'server-only';
import { adminClient } from './supabase/server';
import { flatRows, type ResultData } from './shared';
import { canFetch, fetchFresh, readAnyCache, type Query } from './search-core';
import { escHtml, sendEmail, siteUrl } from './server-utils';

export type AlertRow = { id: string; user_id: string; keyword: string; region: string; lang: string; source: string; baseline: string[] | null; last_run_at: string | null };

const queriesOf = (d: ResultData) => [...new Set(flatRows(d).map((r) => r.q))];

/** Baseline for a new alert: the latest cached result, if any. */
export async function baselineFor(q: Query) {
  const hit = await readAnyCache(q);
  return hit ? queriesOf(hit.data) : null;
}

/** Checks one alert: reuses a result fetched in the last 6 days when there is one, otherwise fetches fresh. */
export async function runAlert(a: AlertRow) {
  const admin = adminClient();
  if (!admin) throw new Error('Database not configured');
  const q: Query = { keyword: a.keyword, region: a.region, lang: a.lang, source: a.source };
  if (!canFetch(q.source)) throw new Error('No data source configured');
  const recent = await readAnyCache(q);
  const res = recent && Date.now() - new Date(recent.fetchedAt).getTime() < 6 * 864e5 ? recent : await fetchFresh(q);
  const now = queriesOf(res.data);
  const before = new Set(a.baseline || []);
  const added = a.baseline ? now.filter((x) => !before.has(x)) : [];
  await admin.from('alerts').update({ baseline: now, last_new: added, last_run_at: new Date().toISOString(), last_error: null }).eq('id', a.id);
  return { added, total: now.length };
}

export async function emailDigest(to: string, items: { keyword: string; region: string; added: string[] }[]) {
  const withNews = items.filter((i) => i.added.length);
  if (!withNews.length) return false;
  const body = withNews.map((i) =>
    `<h3 style="margin:18px 0 6px">${escHtml(i.keyword)} <small style="color:#666">· ${escHtml(i.region)} · ${i.added.length} new</small></h3>`
    + `<ul>${i.added.slice(0, 25).map((q) => `<li>${escHtml(q)}</li>`).join('')}</ul>`).join('');
  const total = withNews.reduce((n, i) => n + i.added.length, 0);
  const html = `<div style="font-family:Arial,sans-serif;color:#1b1838"><h2>New questions India is asking</h2>`
    + `<p>Here is what changed this week for the topics you track on Ask India.</p>${body}`
    + `<p><a href="${siteUrl()}/alerts">Open your alerts</a>. You get this email because you set up a listening alert; remove the topic on that page to stop it.</p></div>`;
  return sendEmail(to, `Ask India: ${total} new questions on ${withNews.length} topic${withNews.length === 1 ? '' : 's'}`, html);
}
