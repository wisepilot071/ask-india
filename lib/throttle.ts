import 'server-only';
import { clientIp, sha } from './server-utils';

// Best-effort burst limit for free, keyless upstream APIs. It is per server instance, so it limits bursts
// rather than giving an exact global count; the daily limits in the database remain the real allowance.
const hits = new Map<string, number[]>();

export function allowBurst(req: Request, bucket: string, max = 30, windowMs = 5 * 60_000) {
  const key = bucket + ':' + sha(clientIp(req));
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); return false; }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > windowMs) hits.delete(k);
  return true;
}
