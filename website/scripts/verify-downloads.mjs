// An opt-in network test for a live Worker. No tokens, draft assets or installer execution.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { chromium } from '@playwright/test';
import { installerNames, validateManifest } from '../../scripts/release-contract.mjs';
import { releasesUrl, repo } from '../src/lib/releases.ts';

const site = process.argv[2] ?? 'https://r2browser.pwp.sh';
const configuration = JSON.parse(await readFile(new URL('../../src-tauri/tauri.conf.json', import.meta.url)));
const folder = await mkdtemp(join(tmpdir(), 'r2browser-downloads-'));
const keyFile = join(folder, 'updater.pub');
const done = new Set();

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  assert.equal(response.status, 200, new URL(url).pathname + ' returned HTTP ' + response.status);
  return response;
}

async function checkPage(page, channel, release) {
  const { version, installers } = release;
  const base = releasesUrl + '/download/v' + version + '/';
  await page.locator('.channels button').nth(channel === 'stable' ? 0 : 1).click();
  await page.locator('.description strong').filter({ hasText: 'v' + version }).waitFor();
  const links = await page.locator('.packages a').evaluateAll(elements => elements.map(a => a.href));
  assert.deepEqual(links, installerNames(version).map(name => base + name));
  assert.deepEqual(links, installers.map(i => i.url));
  const checksums = await page.locator('.resources a[href$="/SHA256SUMS"]').getAttribute('href');
  assert.equal(checksums, base + 'SHA256SUMS');
  const notes = await page.locator('.resources a[href*="/tag/v"]').getAttribute('href');
  assert.equal(notes, releasesUrl + '/tag/v' + version);
  if (done.has(channel)) return;

  const pointer = await (await get(releasesUrl + '/download/updater-' + channel + '/latest.json')).json();
  validateManifest(pointer, { repository: repo, version });
  assert.deepEqual(pointer, await (await get(base + 'latest.json')).json());
  done.add(channel);
  if (done.has(version)) return;
  done.add(version);
  await (await get(notes)).body.cancel();
  const sums = (await (await get(checksums)).text()).trim().split(/\r?\n/);
  const signatures = new Map(Object.values(pointer.platforms).map(p => [p.url, p.signature]));
  assert.equal(signatures.size, 4);
  for (const url of new Set([...links, ...signatures.keys()])) {
    // Names and URLs are fixed by installerNames and validateManifest above.
    const name = url.split('/').at(-1);
    const file = join(folder, name);
    await pipeline((await get(url)).body, createWriteStream(file));
    const pkg = installers.find(i => i.url === url);
    if (pkg) assert.equal((await stat(file)).size, pkg.size);
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    assert.ok(sums.includes(hash.digest('hex') + '  ' + name), 'Checksum mismatch for ' + name);
    if (signatures.has(url)) {
      await writeFile(file + '.sig', Buffer.from(signatures.get(url), 'base64'));
      execFileSync('minisign', ['-Vm', file, '-p', keyFile, '-x', file + '.sig'], { stdio: 'ignore' });
    }
    console.log(name, signatures.has(url) ? 'SHA-256 + minisign OK' : 'SHA-256 OK');
    await rm(file);
  }
}

let browser;
try {
  await writeFile(keyFile, Buffer.from(configuration.plugins.updater.pubkey, 'base64'));
  browser = await chromium.launch();
  const page = await browser.newPage();
  for (const path of ['/', '/zh/']) {
    const pending = page.waitForResponse(response => response.url() === site + '/api/releases');
    const response = await page.goto(site + path);
    assert.equal(response.status(), 200);
    const data = await (await pending).json();
    assert.ok(data.stable || data.beta, 'No releases available');
    for (const channel of ['stable', 'beta']) {
      assert.notEqual(data[channel], 'unavailable', channel + ' channel failed');
      if (data[channel]) await checkPage(page, channel, data[channel]);
      else console.log(path, channel, 'unpublished');
    }
    console.log(path, 'download links OK');
  }
} finally {
  await browser?.close();
  await rm(folder, { force: true, recursive: true });
}
