import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TARGETS, artifactName, installerNames } from '../../scripts/release-contract.mjs';
import { loadChannel } from '../catalog.ts';
import worker from '../worker.ts';
import { releasesUrl } from '../src/lib/releases.ts';

function fixture(version) {
  const base = `${releasesUrl}/download/v${version}/`;
  const date = '2026-01-01T00:00:00Z';
  const platforms = Object.fromEntries(Object.entries(TARGETS).map(([target, config]) =>
    [config.platform, { url: base + artifactName(version, target, config.updater), signature: 'test' }]));
  const assets = installerNames(version).concat('latest.json', 'SHA256SUMS').map(name => ({
    name, state: 'uploaded', size: 512, browser_download_url: base + name
  }));
  return {
    pointer: { version, platforms, pub_date: date },
    release: { tag_name: 'v' + version, draft: false, prerelease: version.includes('-'), published_at: date, assets }
  };
}

function upstream(t, data) {
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.startsWith('https://api.github.com/')) return Response.json(data.release);
    if (url.endsWith('updater-stable/latest.json') && data.noStable) return new Response(null, { status: 404 });
    return Response.json(data.pointer);
  });
}

test('six exact public installers, stable promotion and unpublished stable channel', async t => {
  const data = fixture('1.10.0');
  upstream(t, data);
  const stable = await loadChannel('stable');
  assert.deepEqual(await loadChannel('beta'), stable);
  assert.deepEqual(stable.installers.map(p => p.format), ['dmg', 'dmg', 'exe', 'AppImage', 'deb', 'rpm']);
  assert.equal(new Set(stable.installers.map(p => p.url)).size, 6);
  Object.assign(data, fixture('1.11.0-beta.1'));
  await assert.rejects(loadChannel('stable'));
  data.noStable = true;
  assert.equal(await loadChannel('stable'), null);
  assert.equal((await loadChannel('beta')).version, '1.11.0-beta.1');
});

test('reject wrong channel, incomplete releases, foreign URLs, drafts and pointer substitutions', async t => {
  const data = {};
  upstream(t, data);
  for (const mutate of [
    d => d.release.prerelease = true,
    d => d.release.tag_name = 'updater-beta',
    d => d.release.draft = true,
    d => d.release.assets.pop(),
    d => d.release.assets.shift(),
    d => d.release.assets[0].size = 0,
    d => d.release.assets[0].browser_download_url = 'https://example.org/file.dmg',
    d => d.pointer.platforms['darwin-x86_64'].url = d.pointer.platforms['darwin-aarch64'].url,
    d => d.pointer.version = '1.0.0-rc.1'
  ]) {
    Object.assign(data, fixture('1.0.0'));
    mutate(data);
    await assert.rejects(loadChannel('stable'));
  }
});

test('Worker separates channel caches, ignores query strings and ages out stale data', async t => {
  const cache = new Map();
  const original = globalThis.caches;
  t.after(() => { globalThis.caches = original; });
  globalThis.caches = { open: async () => ({
    put: async (key, value) => cache.set(key, value), match: async key => cache.get(key)?.clone()
  }) };
  const clock = t.mock.method(Date, 'now', () => 0);
  const data = fixture('1.0.0-beta.1');
  data.noStable = true;
  upstream(t, data);
  const call = (method = 'GET') => worker.fetch(new Request('https://example.org/api/releases?x=y', { method }), {}, { waitUntil() {} });
  assert.equal((await call('POST')).status, 405);
  assert.equal((await (await call()).json()).beta.version, data.pointer.version);
  assert.equal(cache.size, 2);
  assert.ok([...cache.keys()].every(key => !key.includes('?')));
  fetch.mock.mockImplementation(async () => { throw new Error('offline'); });
  assert.equal((await (await call()).json()).stable, null);
  clock.mock.mockImplementation(() => 305000);
  const partial = await call();
  assert.equal(partial.headers.get("cache-control"), "no-store");
  const stale = await partial.json();
  assert.equal(stale.stable, 'unavailable');
  assert.equal(stale.beta.cached, true);
  clock.mock.mockImplementation(() => 86400001);
  assert.equal((await call()).status, 503);
});

test('retry transient upstream errors once without retrying a missing channel', async t => {
  const data = fixture('1.2.0-beta.1');
  const counts = { stable: 0, beta: 0, release: 0 };
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('updater-stable/latest.json')) {
      counts.stable++;
      return new Response(null, { status: 404 });
    }
    if (url.endsWith('updater-beta/latest.json')) {
      if (++counts.beta === 1) throw new TypeError('network failure');
      return Response.json(data.pointer);
    }
    if (++counts.release === 1) return new Response(null, { status: 502 });
    return Response.json(data.release);
  });
  assert.equal(await loadChannel('stable'), null);
  assert.equal((await loadChannel('beta')).version, data.pointer.version);
  assert.deepEqual(counts, { stable: 1, beta: 2, release: 2 });
});
