import Prism from 'prismjs'

// Ensure globalThis.Prism is initialized before any Prism language grammar evaluates.
// Static side-effect imports (or grammars merged into the same chunk) fail under
// Vite 8 / Rolldown because prismjs's CJS entry executes lazily while grammar scripts
// read the global `Prism` identifier eagerly at top-level.
const globalScope = globalThis as typeof globalThis & { Prism?: typeof Prism }
if (!globalScope.Prism) {
  globalScope.Prism = Prism
}

const loadedLanguages = new Map<string, Promise<void>>()

const languageLoaders: Record<string, () => Promise<void>> = {
  javascript: async () => {
    await import('prismjs/components/prism-javascript')
  },
  typescript: async () => {
    await ensurePrismLanguage('javascript')
    await import('prismjs/components/prism-typescript')
  },
  jsx: async () => {
    await ensurePrismLanguage('javascript')
    await import('prismjs/components/prism-jsx')
  },
  tsx: async () => {
    await Promise.all([ensurePrismLanguage('jsx'), ensurePrismLanguage('typescript')])
    await import('prismjs/components/prism-tsx')
  },
  c: async () => {
    await import('prismjs/components/prism-c')
  },
  cpp: async () => {
    await ensurePrismLanguage('c')
    await import('prismjs/components/prism-cpp')
  },
  python: async () => {
    await import('prismjs/components/prism-python')
  },
  java: async () => {
    await import('prismjs/components/prism-java')
  },
  csharp: async () => {
    await import('prismjs/components/prism-csharp')
  },
  json: async () => {
    await import('prismjs/components/prism-json')
  },
  yaml: async () => {
    await import('prismjs/components/prism-yaml')
  },
  toml: async () => {
    await import('prismjs/components/prism-toml')
  },
  sql: async () => {
    await import('prismjs/components/prism-sql')
  },
  markdown: async () => {
    await import('prismjs/components/prism-markdown')
  },
  bash: async () => {
    await import('prismjs/components/prism-bash')
  },
  css: async () => {
    await import('prismjs/components/prism-css')
  },
  go: async () => {
    await import('prismjs/components/prism-go')
  },
  rust: async () => {
    await import('prismjs/components/prism-rust')
  },
}

export function ensurePrismLanguage(language: string): Promise<void> {
  if (Prism.languages[language]) {
    return Promise.resolve()
  }
  const loader = languageLoaders[language]
  if (!loader) {
    return Promise.resolve()
  }
  let promise = loadedLanguages.get(language)
  if (!promise) {
    promise = loader().catch(() => {
      loadedLanguages.delete(language)
    })
    loadedLanguages.set(language, promise)
  }
  return promise
}

export { Prism }
