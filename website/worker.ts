import { loadChannel } from './catalog.ts';
import type { Catalog, Channel, Release } from './src/lib/releases.ts';

const fiveMinutes = 300;
const oneDay = 86400;

async function channelData(channel: Channel, request: Request, cache: Cache | undefined, ctx: ExecutionContext): Promise<Catalog[Channel]> {
  const key = new URL(`/__releases/v1/${channel}`, request.url).href;
  const previous = await cache?.match(key).catch(() => undefined);
  const stored = await previous?.json<{ time: number; release: Release | null }>().catch(() => undefined);
  const now = Date.now();
  if (stored && now - stored.time < fiveMinutes * 1000) return stored.release;
  try {
    const release = await loadChannel(channel);
    if (cache) {
      const ttl = release ? oneDay : fiveMinutes;
      ctx.waitUntil(cache.put(key, Response.json({ time: now, release }, {
        headers: { 'Cache-Control': `public, max-age=${ttl}` }
      })).catch(() => undefined));
    }
    return release;
  } catch {
    if (stored?.release && now - stored.time < oneDay * 1000) return { ...stored.release, cached: true };
    return 'unavailable';
  }
}

export default {
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname !== '/api/releases') return env.ASSETS.fetch(request);
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    const cache = await caches.open('r2browser-releases').catch(() => undefined);
    const [stable, beta] = await Promise.all([
      channelData('stable', request, cache, ctx), channelData('beta', request, cache, ctx)
    ]);
    const failed = stable === 'unavailable' && beta === 'unavailable';
    const partial = stable === 'unavailable' || beta === 'unavailable';
    return Response.json({ stable, beta }, {
      status: failed ? 503 : 200,
      headers: { 'Cache-Control': partial ? 'no-store' : 'public, max-age=60', 'X-Content-Type-Options': 'nosniff' }
    });
  }
} satisfies ExportedHandler<{ ASSETS: Fetcher }>;
