import { getViewer } from '@/lib/supabase/server';
import { cleanText, json } from '@/lib/server-utils';
import { UrlError, parsePublicUrl, safeFetch } from '@/lib/net';

export const runtime = 'nodejs';
export const maxDuration = 30;

/**
 * Publishes a draft to the user's own WordPress site through its REST API, using a WordPress
 * "application password". The credentials pass through once and are never stored.
 */
export async function POST(req: Request) {
  const viewer = await getViewer();
  if (!viewer.id) return json({ error: 'Sign in to publish.' }, 401);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  let site: URL;
  try { site = parsePublicUrl(String(b.site || '')); } catch (e) { return json({ error: e instanceof UrlError ? e.message : 'Invalid site address.' }, 400); }
  if (site.protocol !== 'https:') return json({ error: 'Your site must use https so the password is sent securely.' }, 400);
  const user = cleanText(b.username, 120).trim();
  const pass = cleanText(b.appPassword, 200).replace(/\s+/g, ' ').trim();
  const title = cleanText(b.title, 300);
  const html = cleanText(b.html, 200000);
  const status = b.status === 'publish' ? 'publish' : 'draft';
  if (!user || !pass) return json({ error: 'Enter your WordPress username and application password.' }, 400);
  if (!title || !html) return json({ error: 'Nothing to publish.' }, 400);

  const endpoint = new URL('/wp-json/wp/v2/posts', site.origin);
  try {
    const r = await safeFetch(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64'), 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ title, content: html, status, excerpt: cleanText(b.excerpt, 300) }),
    }, { maxBytes: 400_000, timeoutMs: 15000 });
    let j: { link?: string; id?: number; message?: string } = {};
    try { j = JSON.parse(r.body); } catch { /* not JSON */ }
    if (r.status === 401 || r.status === 403) return json({ error: 'WordPress refused the login. Check the username and application password.' }, 400);
    if (r.status === 404) return json({ error: 'No WordPress REST API found at that address.' }, 400);
    if (!r.ok) return json({ error: j.message ? `WordPress said: ${String(j.message).slice(0, 200)}` : `WordPress answered with an error (${r.status}).` }, 502);
    return json({ ok: true, link: j.link || null, id: j.id || null, status });
  } catch (e) {
    return json({ error: e instanceof UrlError ? e.message : 'Could not reach your site.' }, 502);
  }
}
