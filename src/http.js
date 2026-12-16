import { config } from './config.js';

const UA = 'Mozilla/5.0 (job-hunter-bot; personal job search; +https://github.com/)';

export async function http(url, { method = 'GET', body, headers = {}, retries = 2 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        headers: {
          'User-Agent': UA,
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...headers
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(config.timeoutMs)
      });
      if (res.status === 404) return { status: 404, data: null };
      if (res.status === 429) {
        // Rate limited: wait as long as the server asks (up to a minute) and try once more; never hammer.
        const wait = Math.min(Number(res.headers.get('retry-after')) || 0, 60);
        const err = new Error('HTTP 429');
        err.rateLimited = true;
        if (!wait || attempt > 0) throw Object.assign(err, { final: true });
        await new Promise((r) => setTimeout(r, wait * 1000));
        throw err;
      }
      if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) return { status: res.status, data: null };
      const text = await res.text();
      try {
        return { status: res.status, data: JSON.parse(text) };
      } catch {
        return { status: res.status, data: text };
      }
    } catch (e) {
      lastErr = e;
      if (e.final) break;
      if (e.rateLimited) continue;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw lastErr;
}

export async function pool(items, size, fn) {
  const out = [];
  let i = 0;
  const workers = Array.from({ length: Math.max(1, size) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

export const stripHtml = (s = '') =>
  String(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#\d+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
