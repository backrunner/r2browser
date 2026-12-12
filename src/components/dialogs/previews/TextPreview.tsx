import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import './text-preview.css'
import { Prism, ensurePrismLanguage } from './prism-setup'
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
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function escapeHtml(text: string): string {
    const div = document.createElement('div')
    div.textContent = text
    return div.innerHTML
  }

  useEffect(() => {
    setCopied(false)
    setCopyError(false)
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }

    // Check if content is binary
    if (isBinaryContent(content)) {
      setIsBinary(true)
      return
    }

    setIsBinary(false)
    const language = getLanguageFromExtension(fileName)
    const lines = content.split('\n')
    setLineCount(content ? lines.length : 0)

    let cancelled = false
    const highlight = () => {
      try {
        const grammar = Prism.languages[language]
        if (grammar) {
          return Prism.highlight(content, grammar, language)
        }
        return escapeHtml(content)
      } catch (_error) {
        return escapeHtml(content)
      }
    }

    // Show immediate escaped/highlighted content, then upgrade once Prism grammar finishes loading
    setHighlightedCode(highlight())
    void ensurePrismLanguage(language).then(() => {
      if (!cancelled) {
        setHighlightedCode(highlight())
      }
    })

    return () => {
      cancelled = true
    }
  }, [content, fileName])

  useEffect(() => () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current)
    }
  }, [])

  const handleCopyContent = async () => {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      setCopyError(false)
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 2000)
    } catch {
      setCopyError(true)
    }
  }

  if (isBinary) {
    return (
      <div className="flex items-center justify-center h-full min-h-0">
        <div className="text-center">
          <Icons.warning className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{t('preview.binaryTitle')}</p>
          <p className="text-xs text-muted-foreground mt-1">{t('preview.binarySubtitle')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="text-preview h-full min-h-0 flex flex-col bg-muted/20 rounded-lg border overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b px-3 py-2 shrink-0">
        <div className="text-xs text-muted-foreground">
          {t('preview.lines', { count: lineCount })}
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={handleCopyContent}
          title={t('preview.copyToClipboard')}
          aria-label={t('preview.copyToClipboard')}
          className="h-7 px-2"
        >
          {copied ? <Icons.check className="h-3.5 w-3.5" /> : <Icons.copy className="h-3.5 w-3.5" />}
        </Button>
      </div>

      {copyError && <p role="alert" className="px-3 py-2 text-xs text-destructive">{t('preview.copyFailed')}</p>}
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
