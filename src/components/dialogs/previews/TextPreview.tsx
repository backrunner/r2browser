import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import Prism from 'prismjs'
import './text-preview.css'
// Import common language support
import 'prismjs/components/prism-javascript'
import 'prismjs/components/prism-typescript'
import 'prismjs/components/prism-jsx'
import 'prismjs/components/prism-tsx'
import 'prismjs/components/prism-python'
import 'prismjs/components/prism-java'
import 'prismjs/components/prism-c'
import 'prismjs/components/prism-cpp'
import 'prismjs/components/prism-csharp'
import 'prismjs/components/prism-json'
import 'prismjs/components/prism-yaml'
import 'prismjs/components/prism-markdown'
import 'prismjs/components/prism-bash'
import 'prismjs/components/prism-css'
import 'prismjs/components/prism-go'
import 'prismjs/components/prism-rust'
import { Icons } from '@/components/ui/icons'
import { Button } from '@/components/ui/button'
import { getLanguageFromExtension, isBinaryContent } from '@/lib/preview'

interface TextPreviewProps {
  content: string
  fileName: string
}

export function TextPreview({ content, fileName }: TextPreviewProps) {
  const { t } = useTranslation()
  const [highlightedCode, setHighlightedCode] = useState<string>('')
  const [lineCount, setLineCount] = useState<number>(0)
  const [isBinary, setIsBinary] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)

  function escapeHtml(text: string): string {
    const div = document.createElement('div')
    div.textContent = text
    return div.innerHTML
  }

  useEffect(() => {
    // Check if content is binary
    if (isBinaryContent(content)) {
      setIsBinary(true)
      return
    }

    setIsBinary(false)
    const language = getLanguageFromExtension(fileName)
    const lines = content.split('\n')
    setLineCount(content ? lines.length : 0)

    try {
      // Try to highlight with Prism
      const grammar = Prism.languages[language]
      if (grammar) {
        const highlighted = Prism.highlight(content, grammar, language)
        setHighlightedCode(highlighted)
      } else {
        // Fallback to plain text with HTML escaping
        setHighlightedCode(escapeHtml(content))
      }
    } catch (_error) {
      // If highlighting fails, show plain text
      setHighlightedCode(escapeHtml(content))
    }
  }, [content, fileName])

  const handleCopyContent = async () => {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      setCopyError(false)
    } catch {
      setCopyError(true)
    }
  }

  if (isBinary) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="text-center">
          <Icons.warning className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">This file appears to be binary</p>
          <p className="text-xs text-muted-foreground mt-1">Cannot preview binary content</p>
        </div>
      </div>
    )
  }

  return (
    <div className="text-preview h-full min-h-0 flex flex-col bg-muted/20 rounded-lg border overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b px-3 py-2 shrink-0">
        <div className="text-xs text-muted-foreground">
          {lineCount} lines
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={handleCopyContent}
          title="Copy to clipboard"
          aria-label="Copy to clipboard"
          className="h-7 px-2"
        >
          {copied ? <Icons.check className="h-3.5 w-3.5" /> : <Icons.copy className="h-3.5 w-3.5" />}
        </Button>
      </div>

      {copyError && <p role="alert" className="px-3 py-2 text-xs text-destructive">Could not copy. Select the text and copy it manually.</p>}
      {/* Code Container */}
      <div className="flex-1 min-h-0 overflow-auto p-4 select-text">
        {!content && <p className="text-sm text-muted-foreground">{t('files.emptyFile')}</p>}
        <pre className="text-xs leading-relaxed">
          <code
            className={`language-${getLanguageFromExtension(fileName)}`}
            dangerouslySetInnerHTML={{ __html: highlightedCode }}
          />
        </pre>
      </div>
    </div>
  )
}
