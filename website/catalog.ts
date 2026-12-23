import { artifactName, TARGETS, validateManifest } from '../scripts/release-contract.mjs';
import { releasesUrl, repo, type Channel, type Release } from './src/lib/releases.ts';

interface Asset {
  name: string;
  browser_download_url: string;
  state: string;
  size: number;
}
interface GitHubRelease {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  published_at: string;
  assets: Asset[];
}

async function request(url: string) {
  const headers = {
    'User-Agent': 'R2Browser-Site',
    Accept: url.startsWith('https://api.') ? 'application/vnd.github+json' : '*/*'
  };
  // Two sequential requests per channel, bounded by the browser's 13 s deadline.
  // Retry only transient read failures. A missing channel or invalid release is definitive.
  const attempt = () => fetch(url, { headers, signal: AbortSignal.timeout(3000) });
  const response = await attempt().catch(() => null);
  if (response && response.status !== 408 && response.status < 500) return response;
  await response?.body?.cancel().catch(() => undefined);
  return attempt();
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.ok || Number(response.headers.get('Content-Length')) > 1024 * 1024) {
    throw new Error('Invalid upstream response');
  }
  const text = await response.text();
  if (text.length > 1024 * 1024) throw new Error('Oversized upstream response');
  return JSON.parse(text);
}

// Follow the same published pointers as the desktop client. Never infer a release
// from the working tree, release ordering, or the updater-* machine tags.
export async function loadChannel(channel: Channel): Promise<Release | null> {
  const response = await request(`${releasesUrl}/download/updater-${channel}/latest.json`);
  if (response.status === 404) return null;
  const { version } = validateManifest(await readJson(response), { repository: repo }) as { version: string };
  const prerelease = version.includes('-beta.');
  if (channel === 'stable' && prerelease) throw new Error('Invalid stable pointer');
  const tag = `v${version}`;
  const release = await readJson(await request(`https://api.github.com/repos/${repo}/releases/tags/${tag}`)) as GitHubRelease;
  if (release.tag_name !== tag || release.draft !== false || release.prerelease !== prerelease ||
      !Number.isFinite(Date.parse(release.published_at))) throw new Error('Invalid release');

  const assets = new Map(release.assets.map(asset => [asset.name, asset]));
  function verifiedAsset(name: string) {
    const asset = assets.get(name);
    const url = `${releasesUrl}/download/${tag}/${name}`;
    if (asset?.state !== 'uploaded' || !Number.isSafeInteger(asset.size) || asset.size < 1 ||
        asset.browser_download_url !== url) throw new Error('Invalid release asset');
    return { url, size: asset.size };
  }
  verifiedAsset('SHA256SUMS');
  verifiedAsset('latest.json');
  const installers = Object.entries(TARGETS).flatMap(([target, { platform, installers }]) =>
    installers.map(extension => ({
      platform, format: extension.slice(1), ...verifiedAsset(artifactName(version, target, extension))
    })));
  return { version, date: release.published_at, installers };
}
