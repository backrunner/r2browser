import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/ui/icons'

interface ImagePreviewProps {
  url: string
  fileName: string
}

export function ImagePreview({ url, fileName }: ImagePreviewProps) {
  const { t } = useTranslation()
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [imageDimensions, setImageDimensions] = useState<{ width: number; height: number } | null>(null)

  useEffect(() => {
    setIsLoading(true)
    setError(null)

    const img = new Image()
    img.onload = () => {
      setImageDimensions({ width: img.naturalWidth, height: img.naturalHeight })
      setIsLoading(false)
    }
    img.onerror = () => {
      setError(t('preview.imageLoadFailed'))
      setIsLoading(false)
    }
    img.src = url
    return () => { img.onload = null; img.onerror = null }
  }, [url, t])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full min-h-0">
        <div className="text-center">
          <Icons.loading className="h-8 w-8 animate-spin mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">{t('preview.loadingImage')}</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full min-h-0">
        <div className="text-center">
          <Icons.image className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative h-full min-h-0 bg-muted/20 rounded-lg overflow-hidden">
      <TransformWrapper
        initialScale={1}
        minScale={0.1}
        maxScale={10}
        centerOnInit
        wheel={{ step: 0.1 }}
        doubleClick={{ mode: 'reset' }}
      >
        {({ zoomIn, zoomOut, resetTransform }) => (
          <>
            {/* Zoom Controls */}
            <div className="absolute top-3 right-3 z-10 flex gap-1 rounded-md border bg-background p-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={() => zoomIn()}
                title={t('preview.zoomIn')}
                aria-label={t('preview.zoomIn')}
              >
                <Icons.zoomIn className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={() => zoomOut()}
                title={t('preview.zoomOut')}
                aria-label={t('preview.zoomOut')}
              >
                <Icons.zoomOut className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={() => resetTransform()}
                title={t('preview.resetZoom')}
                aria-label={t('preview.resetZoom')}
              >
                <Icons.maximize className="h-4 w-4" />
              </Button>
            </div>

            {/* Image Info */}
            {imageDimensions && (
              <div className="absolute bottom-3 left-3 z-10 bg-background/90 px-2 py-1 rounded-md text-xs">
                {imageDimensions.width} × {imageDimensions.height}
              </div>
            )}

            {/* Image Container */}
            <TransformComponent
              wrapperClass="!w-full !h-full"
              contentClass="!w-full !h-full flex items-center justify-center"
            >
              <img
                src={url}
                alt={fileName}
                className="max-h-full max-w-full object-contain"
              />
            </TransformComponent>
          </>
        )}
      </TransformWrapper>
    </div>
  )
}
