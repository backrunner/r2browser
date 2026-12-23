// Shared by the release pipeline and the public download service. Keep this module portable.
export const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-beta\.(0|[1-9]\d*))?$/
/** @type {Record<string, { platform: string, updater: '.app.tar.gz' | '.exe' | '.AppImage', installers: string[] }>} */
export const TARGETS = {
  'aarch64-apple-darwin': { platform: 'darwin-aarch64', updater: '.app.tar.gz', installers: ['.dmg'] },
  'x86_64-apple-darwin': { platform: 'darwin-x86_64', updater: '.app.tar.gz', installers: ['.dmg'] },
  'x86_64-pc-windows-msvc': { platform: 'windows-x86_64', updater: '.exe', installers: ['.exe'] },
  'x86_64-unknown-linux-gnu': { platform: 'linux-x86_64', updater: '.AppImage', installers: ['.AppImage', '.deb', '.rpm'] },
}

/**
 * @param {string} version
 */
export function parseVersion(version) {
  const match = typeof version === 'string' && VERSION_RE.exec(version)
  if (!match) throw new Error(`Unsupported version: ${version}. Use X.Y.Z or X.Y.Z-beta.N.`)
  return match.slice(1).map((part, index) => part === undefined && index === 3 ? null : BigInt(part))
}

/**
 * @param {string} left
 * @param {string} right
 */
export function compareVersions(left, right) {
  const a = parseVersion(left), b = parseVersion(right)
  for (let i = 0; i < 4; i++) {
    const x = a[i], y = b[i]
    if (x === y) continue
    if (x === null) return 1
    if (y === null) return -1
    return x > y ? 1 : -1
  }
  return 0
}

/**
 * @param {string} tag
 */
export function releaseMetadata(tag) {
  if (!tag?.startsWith('v')) throw new Error('Release tag must start with v.')
  const version = tag.slice(1)
  const parts = parseVersion(version)
  return { tag, version, channel: parts[3] === null ? 'stable' : 'beta' }
}

/**
 * @param {string} version
 * @param {string} target
 * @param {string} extension
 */
export function artifactName(version, target, extension) {
  return `R2-Browser_${version}_${target}${extension}`
}

/**
 * @param {string} version
 */
export function installerNames(version) {
  return Object.entries(TARGETS).flatMap(([target, config]) =>
    config.installers.map(extension => artifactName(version, target, extension)))
}

/**
 * @param {string} target
 */
export function installerPlatform(target) {
  const { platform, updater } = TARGETS[target]
  const suffix = { '.app.tar.gz': 'app', '.exe': 'nsis', '.AppImage': 'appimage' }[updater]
  return `${platform}-${suffix}`
}

/** @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * @param {unknown} manifest
 * @param {{version?: string, repository?: string, complete?: boolean}} [options]
 */
export function validateManifest(manifest, { version, repository, complete = true } = {}) {
  if (!isRecord(manifest) || typeof manifest.version !== 'string') throw new Error('Missing manifest version.')
  parseVersion(manifest.version)
  if (version && manifest.version !== version) throw new Error('Manifest version does not match release tag.')
  if (typeof manifest.pub_date !== 'string' || Number.isNaN(Date.parse(manifest.pub_date))) throw new Error('Missing valid publication date.')
  if (!isRecord(manifest.platforms) || !Object.keys(manifest.platforms).length) throw new Error('Manifest has no platforms.')

  const expected = new Map()
  for (const [target, { platform, updater }] of Object.entries(TARGETS)) {
    const file = artifactName(manifest.version, target, updater)
    expected.set(platform, file)
    expected.set(installerPlatform(target), file)
  }

  const signatures = new Map()
  for (const [platform, entry] of Object.entries(manifest.platforms)) {
    if (!isRecord(entry) || typeof entry.signature !== 'string' || !entry.signature.trim()) throw new Error(`Missing signature: ${platform}`)
    if (typeof entry.url !== 'string') throw new Error(`Missing updater URL: ${platform}`)
    const slug = repository ?? new URL(entry.url).pathname.split('/').slice(1, 3).join('/')
    const base = `https://github.com/${slug}/releases/download/v${manifest.version}/`
    if (!expected.has(platform) || entry.url !== base + expected.get(platform)) {
      throw new Error(`Invalid versioned asset URL: ${platform}`)
    }
    signatures.set(platform, entry.signature)
  }
  for (const [target, { platform }] of Object.entries(TARGETS)) {
    if (complete && !signatures.has(platform)) throw new Error(`Missing platform: ${platform}`)
    const alias = signatures.get(installerPlatform(target))
    if (alias && alias !== signatures.get(platform)) throw new Error(`Conflicting signatures: ${platform}`)
  }
  return manifest
}
