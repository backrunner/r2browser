import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import vm from 'node:vm'
import ts from 'typescript'

const require = createRequire(import.meta.url)
function load(filename) {
  const module = { exports: {} }
  const source = ts.transpileModule(readFileSync(filename, 'utf8'), { fileName: filename, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`, { TextDecoder, console, setTimeout, clearTimeout })(name => name.startsWith('.') ? load(resolve(dirname(filename), name + '.ts')) : require(name), module, module.exports)
  return module.exports
}
const { createTaskLimiter } = load(resolve('src/lib/task-limiter.ts'))
const { readPreviewText, isFileSizePreviewable, getPreviewType } = load(resolve('src/lib/preview.ts'))
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done }); return { promise, resolve } }
const tick = () => new Promise(resolve => setImmediate(resolve))

test('queue resizing respects capacity and failed work releases admission', async () => {
  const run = createTaskLimiter(1); const gate = deferred(); let active = 0, peak = 0, started = 0
  const tasks = Array.from({ length: 6 }, (_, i) => run(async () => {
    started++; active++; peak = Math.max(peak, active)
    try { await gate.promise; if (i === 2) throw new Error('synthetic failure'); return i }
    finally { active-- }
  }))
  await tick(); assert.equal(started, 1)
  run.setConcurrency(3); await tick(); assert.equal(started, 3)
  gate.resolve(); const results = await Promise.allSettled(tasks)
  assert.equal(results.filter(result => result.status === 'rejected').length, 1)
  assert.equal(peak, 3)
  assert.equal(started, 6)
  assert.throws(() => createTaskLimiter(0), /concurrency/)
})

test('preview stream enforces actual byte limits and cancels excess data', async () => {
  let cancelled = false
  const response = new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(8)); controller.enqueue(new Uint8Array(8)) },
    cancel() { cancelled = true },
  }))
  await assert.rejects(readPreviewText(response, 10), /too large/)
  assert.equal(cancelled, true)
  const bytes = new TextEncoder().encode('中文')
  const split = new Response(new ReadableStream({ start(controller) {
    controller.enqueue(bytes.slice(0, 2)); controller.enqueue(bytes.slice(2)); controller.close()
  } }))
  assert.equal(await readPreviewText(split), '中文')
  assert.equal(await readPreviewText(new Response('')), '')
  assert.equal(isFileSizePreviewable({ type: 'file', name: 'empty.txt', size: 0 }), true)
  assert.equal(getPreviewType({ type: 'file', name: 'sound.ogg' }), 'audio')
})
