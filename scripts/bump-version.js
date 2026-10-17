#!/usr/bin/env node
// Manual version editing shares the release parser and all four version files.
import { readFileSync } from 'node:fs'
import { computeNextVersion, updateVersionFiles } from './release.mjs'
import { validateVersions } from './release-utils.mjs'
const bump = process.argv[2]
if (!['major', 'minor', 'patch'].includes(bump) || process.argv.slice(3).some(arg => arg !== '--dry-run')) {
  console.error('Usage: node scripts/bump-version.js <major|minor|patch> [--dry-run]')
  process.exit(1)
}
try {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  validateVersions(version)
  const next = computeNextVersion(version, { channel: 'stable', bump })
  console.log(`Bumping version: ${version} -> ${next}`)
  if (!process.argv.includes('--dry-run')) updateVersionFiles(next)
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}
