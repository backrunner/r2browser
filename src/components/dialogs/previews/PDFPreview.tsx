import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Document, Page, pdfjs } from 'react-pdf'
import { Icons } from '@/components/ui/icons'
import { Button } from '@/components/ui/button'
import pdfWorkerUrl from 'pdfjs-worker?url'
import 'react-pdf/dist/Page/TextLayer.css'
import 'react-pdf/dist/Page/AnnotationLayer.css'
import '@/styles/pdf-preview.css'

// Configure PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

interface PDFPreviewProps {
  url: string
  fileName?: string
}

export function PDFPreview({ url }: PDFPreviewProps) {
  const { t } = useTranslation()
  const [numPages, setNumPages] = useState<number>(0)
  const [pageNumber, setPageNumber] = useState<number>(1)
  const [scale, setScale] = useState<number>(1.0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages)
    setIsLoading(false)
    setError(null)
  }

  const onDocumentLoadError = (error: Error) => {
    setError(t('preview.pdfLoadFailed', { error: error.message }))
    setIsLoading(false)
  }

  const goToPrevPage = () => {
    setPageNumber((prev) => Math.max(1, prev - 1))
  }

  const goToNextPage = () => {
    setPageNumber((prev) => Math.min(numPages, prev + 1))
  }

  const zoomIn = () => {
    setScale((prev) => Math.min(3, prev + 0.25))
  }

  const zoomOut = () => {
    setScale((prev) => Math.max(0.5, prev - 0.25))
  }

  const resetZoom = () => {
    setScale(1.0)
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full min-h-0">
        <div className="text-center">
          <Icons.error className="h-12 w-12 mx-auto mb-2 text-destructive" />
          <p className="text-sm text-muted-foreground">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative h-full min-h-0 bg-muted/20 rounded-lg overflow-hidden flex flex-col border">
      {/* Controls */}
      <div className="flex flex-wrap shrink-0 items-center justify-center gap-1 bg-background px-3 py-2 border-b">
        {/* Page Navigation */}
        <Button
          size="sm"
          variant="ghost"
          onClick={goToPrevPage}
          disabled={pageNumber <= 1 || isLoading}
          title={t('preview.previousPage')}
          aria-label={t('preview.previousPage')}
        >
          <Icons.chevronLeft className="h-4 w-4" />
        </Button>

        <span className="text-sm min-w-[100px] text-center">
          {isLoading
            ? t('common.loading')
            : t('preview.pageIndicator', { current: pageNumber, total: numPages })}
        </span>

        <Button
          size="sm"
          variant="ghost"
          onClick={goToNextPage}
          disabled={pageNumber >= numPages || isLoading}
          title={t('preview.nextPage')}
          aria-label={t('preview.nextPage')}
        >
          <Icons.chevronRight className="h-4 w-4" />
        </Button>

        <div className="w-px h-6 bg-border mx-2" />

        {/* Zoom Controls */}
        <Button
          size="sm"
          variant="ghost"
          onClick={zoomOut}
          disabled={isLoading}
          title={t('preview.zoomOut')}
          aria-label={t('preview.zoomOut')}
        >
          <Icons.zoomOut className="h-4 w-4" />
        </Button>

        <span className="text-sm min-w-[50px] text-center">
          {Math.round(scale * 100)}%
        </span>

        <Button
          size="sm"
          variant="ghost"
          onClick={zoomIn}
          disabled={isLoading}
          title={t('preview.zoomIn')}
          aria-label={t('preview.zoomIn')}
        >
          <Icons.zoomIn className="h-4 w-4" />
        </Button>

        <Button
          size="sm"
          variant="ghost"
          onClick={resetZoom}
          disabled={isLoading}
          title={t('preview.resetZoom')}
          aria-label={t('preview.resetZoom')}
        >
          <Icons.maximize className="h-4 w-4" />
        </Button>
      </div>

      {/* PDF Document */}
      <div className="flex-1 min-h-0 overflow-auto p-4">
        <Document
          suspense={false}
          file={url}
          onLoadSuccess={onDocumentLoadSuccess}
          onLoadError={onDocumentLoadError}
          loading={
            <div className="flex items-center justify-center p-8">
              <Icons.loading className="h-8 w-8 animate-spin" />
            </div>
          }
        >
          <Page
            pageNumber={pageNumber}
            scale={scale}
            loading={
              <div className="flex items-center justify-center p-8">
                <Icons.loading className="h-6 w-6 animate-spin" />
              </div>
            }
            className="w-fit mx-auto shadow-sm"
          />
        </Document>
      </div>
    </div>
  )
}
