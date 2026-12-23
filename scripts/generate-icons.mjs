import { copyFile, mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { run } from '@tauri-apps/cli'

// Tauri also emits mobile projects. Copy only the desktop assets we ship.
const output = await mkdtemp(join(tmpdir(), 'r2browser-icons-'))
try {
  await run(['icon', 'docs/assets/logo.svg', '--output', output])
  for (const entry of await readdir(output, { withFileTypes: true })) {
    if (entry.isFile()) await copyFile(join(output, entry.name), join('src-tauri/icons', entry.name))
  }
  await copyFile(join(output, 'icon.png'), 'src-tauri/app-icon.png')
  await copyFile(join(output, '128x128.png'), 'src/assets/app-icon.png')
  await copyFile(join(output, '128x128@2x.png'), 'website/static/app-icon.png')
} finally {
  await rm(output, { recursive: true, force: true })
}
