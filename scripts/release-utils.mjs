import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { VERSION_RE, compareVersions } from './release-contract.mjs'
export * from './release-contract.mjs'

// The existing Homebrew cask tracks public betas only until the first stable.
export function distributionPolicy(version, releases) {
  const published = releases.filter(item => !item.draft && item.tag_name.startsWith('v'))
    .map(item => item.tag_name.slice(1)).filter(tag => VERSION_RE.test(tag))
  const stable = published.filter(tag => !tag.includes('-'))
  const atLeast = previous => compareVersions(version, previous) >= 0
  const makeLatest = !version.includes('-') && stable.every(atLeast)
  const updateTap = makeLatest || (version.includes('-') && stable.length === 0 && published.every(atLeast))
  return { makeLatest, updateTap }
}

export function validateVersions(version, root = '.') {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const tauri = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8'))
  const cargo = readFileSync(join(root, 'src-tauri/Cargo.toml'), 'utf8').match(/^version = "([^"]+)"/m)?.[1]
  const lock = readFileSync(join(root, 'src-tauri/Cargo.lock'), 'utf8').match(/\[\[package\]\]\r?\nname = "r2browser"\r?\nversion = "([^"]+)"/)?.[1]
  for (const [file, found] of Object.entries({ 'package.json': pkg.version, 'tauri.conf.json': tauri.version, 'Cargo.toml': cargo, 'Cargo.lock': lock })) {
    if (found !== version) throw new Error(`${file}: expected ${version}, found ${found}`)
  }
}

export function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = join(directory, entry.name)
    return entry.isDirectory() ? walk(file) : entry.isFile() ? [file] : []
  })
}
