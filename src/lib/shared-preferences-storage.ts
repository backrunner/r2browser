import { createJSONStorage } from 'zustand/middleware'

interface PersistedPreferences { state: Record<string, unknown>; version?: number }

/** Restore only known primitive fields; persisted JSON cannot replace actions. */
export function restorePreferences<T extends object>(saved: unknown, defaults: T): T {
  const result = { ...defaults }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return result
  for (const key of Object.keys(defaults) as Array<keyof T>) {
    const value = (saved as Record<keyof T, unknown>)[key]
    const baseline = defaults[key]
    if ((baseline === null ? value === null || typeof value === 'string' : typeof value === typeof baseline)
      && (typeof value !== 'number' || Number.isFinite(value))) result[key] = value as T[keyof T]
  }
  return result
}
function parse(value: string | null): PersistedPreferences | undefined {
  try {
    const parsed: unknown = JSON.parse(value ?? 'null')
    if (parsed && typeof parsed === 'object' && 'state' in parsed && parsed.state && typeof parsed.state === 'object' && !Array.isArray(parsed.state)) return parsed as PersistedPreferences
  } catch { /* Invalid UI preferences fall back to defaults. */ }
  return undefined
}

/** Merge only fields changed by this window, including its first write. */
export function sharedPreferencesStorage<T>(defaults?: T) {
  const snapshots = new Map<string, string>()
  return createJSONStorage<T>(() => ({
    getItem: key => {
      const value = localStorage.getItem(key)
      if (value !== null && parse(value)) { snapshots.set(key, value); return value }
      if (defaults) snapshots.set(key, JSON.stringify({ state: defaults, version: 0 }))
      return null
    },
    setItem: (key, value) => {
      const previous = snapshots.get(key)
      if (previous === value) return
      const next = parse(value)
      if (!next) return
      const prior = parse(previous ?? null)
      const current = parse(localStorage.getItem(key))
      const changes = prior ? Object.fromEntries(Object.entries(next.state).filter(([name, item]) => JSON.stringify(item) !== JSON.stringify(prior.state[name]))) : next.state
      const merged = { ...next, state: { ...current?.state, ...changes } }
      snapshots.set(key, value)
      localStorage.setItem(key, JSON.stringify(merged))
    },
    removeItem: key => { snapshots.delete(key); localStorage.removeItem(key) },
  }))
}
