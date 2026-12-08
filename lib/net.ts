import 'server-only';
import dns from 'node:dns/promises';
import net from 'node:net';

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isPrivateIp(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('ff');
}

export class UrlError extends Error {}

/** Parses a user-typed address ("site.com" or a full URL) into a public http(s) URL. */
export function parsePublicUrl(raw: string): URL {
  let s = raw.trim();
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u: URL;
  try { u = new URL(s); } catch { throw new UrlError('That doesn’t look like a web address.'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new UrlError('Use an http or https address.');
  if (u.username || u.password) throw new UrlError('Remove the login details from the address.');
  if (u.port && !['80', '443'].includes(u.port)) throw new UrlError('Only standard web ports are allowed.');
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || !host.includes('.')) {
    throw new UrlError('Use a public website address.');
  }
  return u;
}

async function assertPublicHost(u: URL) {
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!addrs.length) throw new UrlError('That website could not be found.');
  if (addrs.some(isPrivateIp)) throw new UrlError('Use a public website address.');
}

/**
 * Fetches a public URL with redirects checked hop by hop, a timeout and a size cap.
 * Note: DNS is checked before connecting; this blocks ordinary SSRF but not a deliberate DNS-rebinding race.
 */
export async function safeFetch(url: URL, init: RequestInit = {}, opts: { maxBytes?: number; timeoutMs?: number } = {}) {
  const maxBytes = opts.maxBytes ?? 1_500_000;
  let cur = url;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicHost(cur);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 8000);
    let res: Response;
    try {
      res = await fetch(cur, { ...init, redirect: 'manual', signal: ctrl.signal, cache: 'no-store' });
    } catch {
      clearTimeout(t);
      throw new UrlError('The website did not respond.');
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      clearTimeout(t);
      cur = parsePublicUrl(new URL(res.headers.get('location')!, cur).toString());
      continue;
    }
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > maxBytes) { ctrl.abort(); break; }
        chunks.push(value);
      }
    }
    clearTimeout(t);
    const body = Buffer.concat(chunks).toString('utf8');
    return { status: res.status, ok: res.ok, url: cur, headers: res.headers, body };
  }
  throw new UrlError('Too many redirects.');
}
