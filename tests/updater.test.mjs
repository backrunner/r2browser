import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
const update = (channel = 'stable') => ({ channel, currentVersion: '1.0.0', version: channel === 'stable' ? '1.1.0' : '1.2.0-beta.1' })

// Exercise the real hook with retained hook slots and controlled IPC completion.
function harness(invoke, timers, label = 'main') {
  let channel = 'stable', index = 0, effects = [], result
  const slots = [], cleanups = []
  const preferences = Object.assign(selector => selector({ updateChannel: channel }), { getState: () => ({ updateChannel: channel }) })
  const react = {
    useState(initial) {
      const slot = index++
      if (!(slot in slots)) slots[slot] = initial
      return [slots[slot], next => { slots[slot] = typeof next === 'function' ? next(slots[slot]) : next }]
    },
    useRef(initial) { const slot = index++; return slots[slot] ??= { current: initial } },
    useCallback: callback => callback,
    useEffect(callback, deps) {
      const slot = index++
      if (!slots[slot] || deps.some((dep, i) => dep !== slots[slot][i])) {
        slots[slot] = deps
        effects.push(() => { cleanups[slot]?.(); cleanups[slot] = callback() })
      }
    },
  }
  const logger = new Proxy({}, { get: () => () => {} })
  const modules = {
    react,
    '@tauri-apps/api/core': { invoke },
    '@tauri-apps/api/webviewWindow': { getCurrentWebviewWindow: () => ({ label, listen: async () => () => {} }) },
    '../lib/logger': { logger },
    '../stores/app-store': { useAppStore: selector => selector({ appInfo: { version: '1.0.0' } }) },
    '../stores/preferences-store': { usePreferencesStore: preferences },
  }
  const source = readFileSync(new URL('../src/hooks/use-updater.ts', import.meta.url), 'utf8').replaceAll('import.meta.env.DEV', timers ? 'false' : 'true')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}
  vm.runInNewContext(compiled, { exports, require: name => modules[name], setTimeout, clearTimeout, ...timers })
  const render = () => { index = 0; result = exports.useUpdater(); const pending = effects; effects = []; pending.forEach(effect => effect()); return result }
  render()
  return { render, setChannel: next => { channel = next; render() }, dispose: () => cleanups.forEach(cleanup => cleanup?.()) }
}

test('late check cannot expose an update after switching channels, even away and back', async t => {
  const pending = deferred()
  const hook = harness(() => pending.promise); t.after(hook.dispose)
  const checking = hook.render().checkForUpdates()
  hook.setChannel('beta'); hook.setChannel('stable')
  pending.resolve(update())
  await checking
  assert.equal(hook.render().status.available, false)
  assert.equal(hook.render().status.checking, false)
})

test('duplicate checks and installs are serialized and ready state survives channel changes', async t => {
  const download = deferred(); let checks = 0, installs = 0
  const hook = harness(async command => {
    if (command === 'check_for_app_update') { checks++; return update() }
    if (command === 'download_and_install_app_update') { installs++; return download.promise }
  }); t.after(hook.dispose)
  const initial = hook.render()
  await Promise.all([initial.checkForUpdates(), initial.checkForUpdates()])
  assert.equal(checks, 1)
  const available = hook.render()
  const installing = available.downloadAndInstall()
  assert.equal(await available.downloadAndInstall(), false)
  assert.equal(installs, 1)
  hook.setChannel('beta')
  assert.equal(hook.render().status.downloading, true)
  download.resolve()
  assert.equal(await installing, true)
  hook.setChannel('stable')
  assert.equal(hook.render().status.readyToInstall, true)
  assert.equal(hook.render().status.latestVersion, '1.1.0')
  await hook.render().checkForUpdates()
  assert.equal(checks, 1, 'an installed update must restart before another check')
})

test('Rust string errors reach the UI and a failed check can be retried', async t => {
  let fail = true
  const hook = harness(async () => { if (fail) throw 'Pause transfers in all windows.'; return update() }); t.after(hook.dispose)
  await hook.render().checkForUpdates()
  assert.equal(hook.render().status.error, 'Pause transfers in all windows.')
  fail = false
  await hook.render().checkForUpdates()
  assert.equal(hook.render().status.available, true)
})

test('manual Linux releases open only the selected version without install or restart', async t => {
  const calls = []
  const hook = harness(async (command, args) => {
    calls.push([command, args])
    if (command === 'check_for_app_update') return { ...update(), manualInstall: true }
  })
  t.after(hook.dispose)
  await hook.render().checkForUpdates()
  await hook.render().updateAndRestart()
  assert.deepEqual(calls.map(([command]) => command), ['check_for_app_update', 'open_update_release'])
  assert.equal(calls[1][1].expectedVersion, '1.1.0')
  assert.equal(hook.render().status.downloading, false)
})

test('only the main window schedules checks and stops when an update is available', async t => {
  const timers = new Map()
  const schedule = (fn, delay) => { timers.set(delay, fn); return delay }
  const cancel = delay => timers.delete(delay)
  const clock = { setTimeout: schedule, setInterval: schedule, clearTimeout: cancel, clearInterval: cancel }
  let checks = 0
  const check = async () => ++checks === 1 ? null : update()
  const secondary = harness(check, clock, 'manager-test')
  t.after(secondary.dispose)
  assert.equal(timers.size, 0)
  const main = harness(check, clock)
  t.after(main.dispose)
  timers.get(5000)()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(checks, 1)
  timers.get(21600000)()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(main.render().status.available, true)
  assert.equal(timers.size, 0)
})

test('release notes use the checked version only and ignore stale channel state', async t => {
  const calls = []
  const hook = harness(async (command, args) => {
    if (command === 'check_for_app_update') return update()
    calls.push([command, Object.keys(args), args.expectedVersion])
  })
  t.after(hook.dispose)
  await hook.render().checkForUpdates()
  const checked = hook.render()
  await checked.openRelease()
  hook.setChannel('beta')
  await checked.openRelease()
  assert.deepEqual(calls, [['open_update_release', ['expectedVersion'], '1.1.0']])
})
