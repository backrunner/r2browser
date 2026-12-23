import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { compareVersions, distributionPolicy, releaseMetadata, TARGETS, validateManifest, validateVersions } from '../scripts/release-utils.mjs'
import { computeNextVersion } from '../scripts/release.mjs'

const root = resolve(import.meta.dirname, '..')
const fixture = t => { const dir = mkdtempSync(join(tmpdir(), 'r2browser-release-test-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir }

test('Unix build stops on lint failure and forwards unsigned locked build arguments', { skip: process.platform === 'win32' }, t => {
  const dir = fixture(t)
  const log = join(dir, 'calls')
  const pnpm = join(dir, 'pnpm')
  writeFileSync(pnpm, '#!/bin/bash\nprintf "%s\\n" "$*" >> "$BUILD_TEST_LOG"\nif [[ "$*" == "run lint" ]]; then exit "${BUILD_TEST_LINT_STATUS:-0}"; fi\n')
  chmodSync(pnpm, 0o755)
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, BUILD_TEST_LOG: log, BUILD_TEST_LINT_STATUS: '7' }
  const build = (...args) => spawnSync('bash', [join(root, 'scripts/build.sh'), '--no-sign', '--skip-deps', ...args], { cwd: root, env, encoding: 'utf8' })
  assert.equal(build().status, 7)
  assert.doesNotMatch(readFileSync(log, 'utf8'), /tauri build/)
  env.BUILD_TEST_LINT_STATUS = '0'
  writeFileSync(log, '')
  assert.equal(build('--debug').status, 0)
  assert.match(readFileSync(log, 'utf8'), /tauri build --debug --no-sign --config .*createUpdaterArtifacts.*false.* -- --locked/)
  assert.doesNotMatch(readFileSync(log, 'utf8'), /run build/)
  assert.notEqual(build('--unknown').status, 0)
  assert.equal(build('--help').status, 0)
})

test('only stable and beta semver tags are accepted', () => {
  assert.equal(releaseMetadata('v1.2.3').channel, 'stable')
  assert.equal(releaseMetadata('v1.2.3-beta.10').channel, 'beta')
  for (const tag of ['1.2.3', 'v01.2.3', 'v1.2.3-beta.01', 'v1.2.3-nightly.1', 'v1.2.3-rc.1', 'v1.2.3+build', 'v1.2.3;echo bad']) assert.throws(() => releaseMetadata(tag))
})

test('channel advancement compares numerically and promotes beta to stable', () => {
  assert.equal(compareVersions('1.2.3-beta.10', '1.2.3-beta.9'), 1)
  assert.equal(compareVersions('1.2.3', '1.2.3-beta.10'), 1)
  assert.equal(compareVersions('1.2.3', '1.3.0-beta.1'), -1)
  assert.equal(compareVersions('1.10.0', '1.9.0'), 1)
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0)
  assert.equal(computeNextVersion('1.2.3', { channel: 'beta', bump: 'minor' }), '1.3.0-beta.1')
  assert.equal(computeNextVersion('1.3.0-beta.9', { channel: 'beta', bump: 'prerelease' }), '1.3.0-beta.10')
  assert.equal(computeNextVersion('1.3.0-beta.10', { channel: 'stable', bump: 'release' }), '1.3.0')
  assert.throws(() => computeNextVersion('1.2.3', { channel: 'stable', version: '1.3.0-beta.1' }))
})

test('Homebrew tracks public beta until stable and never follows drafts or older reruns', () => {
  const published = [{ tag_name: 'updater-beta' }, { tag_name: 'v1.0.0-beta.10' }, { tag_name: 'v1.0.0', draft: true }]
  assert.equal(distributionPolicy('1.0.0-beta.9', published).updateTap, false)
  assert.deepEqual(distributionPolicy('1.0.0-beta.11', published), { updateTap: true, makeLatest: false })
  published.push({ tag_name: 'v1.0.0' })
  assert.deepEqual(distributionPolicy('1.1.0-beta.1', published), { updateTap: false, makeLatest: false })
  assert.deepEqual(distributionPolicy('0.9.0', published), { updateTap: false, makeLatest: false })
  assert.deepEqual(distributionPolicy('1.0.1', published), { updateTap: true, makeLatest: true })
})

test('build artifacts yield a complete signed manifest without architecture collisions', t => {
  const dir = fixture(t)
  const output = join(dir, 'output')
  const version = JSON.parse(readFileSync(join(root, 'package.json'))).version
  const env = { ...process.env, RELEASE_TAG: `v${version}`, GITHUB_REPOSITORY: 'backrunner/r2browser' }
  for (const [target, config] of Object.entries(TARGETS)) {
    const bundle = join(dir, target)
    mkdirSync(bundle)
    for (const extension of new Set([...config.installers, config.updater])) writeFileSync(join(bundle, `R2 Browser${extension}`), `${target} artifact`)
    writeFileSync(join(bundle, `R2 Browser${config.updater}.sig`), 'fixture-signature\n')
    execFileSync(process.execPath, ['scripts/prepare-release-artifacts.mjs', target, bundle, output], { cwd: root, env })
  }
  execFileSync(process.execPath, ['scripts/merge-updater-manifest.mjs', '--input', output, '--output', join(dir, 'latest.json')], { cwd: root, env })
  const manifest = JSON.parse(readFileSync(join(dir, 'latest.json')))
  validateManifest(manifest, { version, repository: env.GITHUB_REPOSITORY })
  assert.notEqual(manifest.platforms['darwin-aarch64'].url, manifest.platforms['darwin-x86_64'].url)
  const swapped = structuredClone(manifest)
  swapped.platforms['darwin-aarch64-app'].url = swapped.platforms['darwin-x86_64'].url
  assert.throws(() => validateManifest(swapped), /Invalid versioned asset URL/)
  const mismatched = structuredClone(manifest)
  mismatched.platforms['linux-x86_64-appimage'].signature = 'different'
  assert.throws(() => validateManifest(mismatched), /Conflicting signatures/)
  const incomplete = structuredClone(manifest)
  delete incomplete.platforms['linux-x86_64']
  assert.throws(() => validateManifest(incomplete), /Missing platform/)
  const unsigned = structuredClone(manifest)
  unsigned.platforms['windows-x86_64'].signature = ''
  assert.throws(() => validateManifest(unsigned), /Missing signature/)
  const wrongURL = structuredClone(manifest)
  wrongURL.platforms['windows-x86_64'].url = 'https://github.com/attacker/repo/releases/download/v0.1.0/setup.exe'
  assert.throws(() => validateManifest(wrongURL, { repository: env.GITHUB_REPOSITORY }), /Invalid versioned asset URL/)
  assert.throws(() => validateManifest(manifest, { version: '99.0.0' }), /version/)

  if (process.platform !== 'win32') {
    const bin = join(dir, 'bin')
    const state = join(dir, 'mock-release.json')
    const sha = 'a'.repeat(40)
    mkdirSync(bin)
    cpSync(join(dir, 'latest.json'), join(output, 'latest.json'))
    writeFileSync(join(bin, 'minisign'), '#!/bin/sh\nexit 0\n', { mode: 0o755 })
    writeFileSync(join(bin, 'gh'), `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
const state = process.env.MOCK_RELEASE_STATE;
const releases = 'repos/backrunner/r2browser/releases';
if (args[0] === 'api' && args[1] === releases) {
  console.log(JSON.stringify([fs.existsSync(state) ? [JSON.parse(fs.readFileSync(state)).release] : []]));
} else if (args[0] === 'api' && args[1] === '-X' && args[2] === 'POST' && args[3] === releases && args.includes('draft=true') && args.includes('target_commitish=' + process.env.RELEASE_SHA)) {
  const release = { id: 1, tag_name: process.env.RELEASE_TAG, draft: true, target_commitish: process.env.RELEASE_SHA };
  fs.writeFileSync(state, JSON.stringify({ release, assets: [] }));
  console.log(JSON.stringify(release));
} else if (args[0] === 'api' && args[1] === releases + '/1/assets') {
  console.log(JSON.stringify([JSON.parse(fs.readFileSync(state)).assets]));
} else if (args[0] === 'release' && args[1] === 'upload' && args[2] === process.env.RELEASE_TAG) {
  const current = JSON.parse(fs.readFileSync(state));
  current.assets = args.slice(3, args.indexOf('--repo')).map(file => ({ name: require('node:path').basename(file), size: fs.statSync(file).size }));
  fs.writeFileSync(state, JSON.stringify(current));
} else {
  throw new Error('Unexpected release operation: ' + args.join(' '));
}
`, { mode: 0o755 })
    const draftEnv = { ...env, GITHUB_OUTPUT: join(dir, 'outputs'), PATH: `${bin}:${env.PATH}`, RELEASE_DRAFT_ONLY: 'true', RELEASE_SHA: sha, MOCK_RELEASE_STATE: state }
    execFileSync(process.execPath, ['scripts/publish-release.mjs', output], { cwd: root, env: draftEnv })
    const { release, assets } = JSON.parse(readFileSync(state, 'utf8'))
    assert.equal(release.target_commitish, sha)
    assert.equal(release.draft, true)
    assert.ok(assets.some(asset => asset.name === 'SHA256SUMS'))
    const missing = join(output, `R2-Browser_${version}_aarch64-apple-darwin.dmg`)
    rmSync(missing)
    const failure = spawnSync(process.execPath, ['scripts/publish-release.mjs', output], { cwd: root, env: draftEnv })
    assert.match(failure.stderr.toString(), /Missing or empty installer/)
    rmSync(join(output, 'latest.json'))
  }

  rmSync(join(output, `manifest-x86_64-unknown-linux-gnu.json`))
  const result = spawnSync(process.execPath, ['scripts/merge-updater-manifest.mjs', '--input', output, '--output', join(dir, 'bad.json')], { cwd: root, env })
  assert.notEqual(result.status, 0, 'a partial matrix must never publish')
})

test('release dry run is inert and local preparation commits all four version files', t => {
  const dir = fixture(t)
  mkdirSync(join(dir, 'src-tauri'))
  cpSync(join(root, 'scripts'), join(dir, 'scripts'), { recursive: true })
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '1.0.0', type: 'module' }) + '\n')
  writeFileSync(join(dir, 'src-tauri/tauri.conf.json'), JSON.stringify({ version: '1.0.0' }) + '\n')
  writeFileSync(join(dir, 'src-tauri/Cargo.toml'), '[package]\nname = "r2browser"\nversion = "1.0.0"\n')
  writeFileSync(join(dir, 'src-tauri/Cargo.lock'), 'version = 4\n\n[[package]]\nname = "r2browser"\nversion = "1.0.0"\n')
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null' }
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, encoding: 'utf8' }).trim()
  git('init', '-b', 'main'); git('config', 'user.email', 'test@example.invalid'); git('config', 'user.name', 'Release Test')
  git('add', '.'); git('commit', '-m', 'fixture')
  const release = (...args) => execFileSync(process.execPath, ['scripts/release.mjs', '--channel', 'beta', '--bump', 'patch', ...args], { cwd: dir, env })
  release('--dry-run')
  assert.equal(git('status', '--porcelain'), '')
  assert.equal(git('tag', '--list'), '')
  release('--no-push', '--skip-checks')
  assert.equal(git('status', '--porcelain'), '')
  assert.equal(git('tag', '--list'), 'v1.0.1-beta.1')
  assert.match(readFileSync(join(dir, 'src-tauri/Cargo.lock'), 'utf8'), /version = "1.0.1-beta.1"/)
  assert.equal(git('diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD').split('\n').length, 4)
})

test('version validation accepts Windows CRLF Cargo.lock files', t => {
  const dir = fixture(t)
  mkdirSync(join(dir, 'src-tauri'))
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '1.0.0' }) + '\n')
  writeFileSync(join(dir, 'src-tauri/tauri.conf.json'), JSON.stringify({ version: '1.0.0' }) + '\n')
  writeFileSync(join(dir, 'src-tauri/Cargo.toml'), '[package]\r\nname = "r2browser"\r\nversion = "1.0.0"\r\n')
  writeFileSync(join(dir, 'src-tauri/Cargo.lock'), 'version = 4\r\n\r\n[[package]]\r\nname = "r2browser"\r\nversion = "1.0.0"\r\n')
  validateVersions('1.0.0', dir)
})

test('manual version bump handles beta and CRLF without creating commits or tags', t => {
  const dir = fixture(t)
  mkdirSync(join(dir, 'src-tauri'))
  cpSync(join(root, 'scripts'), join(dir, 'scripts'), { recursive: true })
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '1.0.0-beta.1', type: 'module' }))
  writeFileSync(join(dir, 'src-tauri/tauri.conf.json'), JSON.stringify({ version: '1.0.0-beta.1' }))
  writeFileSync(join(dir, 'src-tauri/Cargo.toml'), '[package]\r\nname = "r2browser"\r\nversion = "1.0.0-beta.1"\r\n')
  writeFileSync(join(dir, 'src-tauri/Cargo.lock'), 'version = 4\r\n\r\n[[package]]\r\nname = "r2browser"\r\nversion = "1.0.0-beta.1"\r\n')
  execFileSync(process.execPath, ['scripts/bump-version.js', 'patch', '--dry-run'], { cwd: dir })
  validateVersions('1.0.0-beta.1', dir)
  execFileSync(process.execPath, ['scripts/bump-version.js', 'patch'], { cwd: dir })
  validateVersions('1.0.1', dir)
})
