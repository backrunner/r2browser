/** Share one FIFO admission queue across batches and react to preference changes. */
export function createTaskLimiter(initialConcurrency: number) {
  let concurrency = validate(initialConcurrency)
  let active = 0
  const pending: Array<() => void> = []
  function validate(value: number) {
    if (!Number.isInteger(value) || value < 1) throw new RangeError('Invalid concurrency')
    return value
  }
  const drain = () => {
    while (active < concurrency && pending.length) {
      active += 1
      pending.shift()?.()
    }
  }
  async function run<T>(task: () => Promise<T>): Promise<T> {
    await new Promise<void>(resolve => { pending.push(resolve); drain() })
    try { return await task() }
    finally { active -= 1; drain() }
  }
  return Object.assign(run, {
    setConcurrency(value: number) { concurrency = validate(value); drain() },
  })
}
