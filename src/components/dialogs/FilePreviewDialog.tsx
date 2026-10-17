import { useShallow } from 'zustand/react/shallow'
import { useState, useEffect, useCallback, useRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Icons } from '@/components/ui/icons'
import { FileItem, FilePreview, PresignedUrlResponse } from '@/types'
import { getFileTypeLabel } from '@/lib/file'
import {
  getPreviewType,
  isPreviewable,
  isFileSizePreviewable,
  formatFileSize,
  readPreviewText
} from '@/lib/preview'
import { useAppStore } from '@/stores/app-store'
import { ImagePreview } from './previews/ImagePreview'
import { TextPreview } from './previews/TextPreview'
import { PDFPreview } from './previews/PDFPreview'
import { MediaPreview } from './previews/MediaPreview'
import { logError } from '@/lib/logger'

interface FilePreviewDialogProps {
  file: FileItem | null
  open: boolean
  onClose: () => void
}

export function FilePreviewDialog({ file, open, onClose }: FilePreviewDialogProps) {
  const { currentSession } = useAppStore(useShallow(state => ({
    currentSession: state.currentSession,
  })))
  const [preview, setPreview] = useState<FilePreview | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const previewRequestIdRef = useRef(0)

  const sessionId = currentSession?.id
  const loadPreview = useCallback(async (file: FileItem, signal: AbortSignal) => {
    if (!sessionId) return

    const requestId = ++previewRequestIdRef.current
    const shouldApply = () => !signal.aborted && previewRequestIdRef.current === requestId

    setIsLoading(true)
    setPreview(null)
    setPreviewUrl(null)

    try {
      const previewType = getPreviewType(file)

      // Check if file is previewable
      if (!isPreviewable(file)) {
        if (shouldApply()) {
          setPreview({
            type: 'unknown',
            error: 'This file type cannot be previewed',
          })
          setIsLoading(false)
        }
        return
      }

      // Check file size
      if (!isFileSizePreviewable(file)) {
        if (shouldApply()) {
          setPreview({
            type: previewType,
            error: 'File is too large to preview',
          })
          setIsLoading(false)
        }
        return
      }

      // Generate presigned URL for the file
      const response = await invoke<PresignedUrlResponse>('generate_presigned_url', {
        sessionId,
        key: file.key,
        method: 'GET',
        expiresIn: 3600, // 1 hour
      })

      if (!shouldApply()) return
      const url = response.url

      // For text files, fetch the content
      if (previewType === 'text') {
        const textResponse = await fetch(url, { signal })
        if (!textResponse.ok) {
          throw new Error('Failed to fetch file content')
        }
        const content = await readPreviewText(textResponse)

        if (shouldApply()) {
          setPreview({
            type: 'text',
            content,
          })
        }
      } else {
        // For other types, just provide the URL
        if (shouldApply()) {
          setPreviewUrl(url)
          setPreview({
            type: previewType,
            url,
          })
        }
      }
    } catch (error) {
      if (signal.aborted) return
      void logError(error, 'Failed to load preview', 'file-preview')
      if (shouldApply()) {
        setPreview({
          type: 'unknown',
          error: `Failed to load preview: ${error instanceof Error ? error.message : 'Unknown error'}`,
        })
      }
    } finally {
      if (shouldApply()) {
        setIsLoading(false)
      }
    }
  }, [sessionId])

  useEffect(() => {
    const controller = new AbortController()
    if (file && open) {
      void loadPreview(file, controller.signal)
    } else {
      // Clean up when dialog is closed
      previewRequestIdRef.current += 1
      setPreview(null)
      setPreviewUrl(null)
      setIsLoading(false)
    }
    return () => { controller.abort(); previewRequestIdRef.current += 1 }
  }, [file, open, loadPreview])

  // Handle keyboard shortcuts
  useEffect(() => {
    if (!open) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!file) return null

  const renderPreview = () => {
    if (isLoading) {
      return (
        <div className="flex items-center justify-center h-full min-h-0 select-none">
          <div className="text-center">
            <Icons.loading className="h-8 w-8 animate-spin mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">Loading preview...</p>
          </div>
        </div>
      )
    }

    if (preview?.error) {
      return (
        <div className="flex items-center justify-center h-full min-h-0 select-none">
          <div className="text-center">
            <Icons.warning className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{preview.error}</p>
          </div>
        </div>
      )
    }

    if (!preview) return null

    switch (preview.type) {
      case 'image':
        return previewUrl ? (
          <ImagePreview key={previewUrl} url={previewUrl} fileName={file.name} />
        ) : null

      case 'text':
        return preview.content !== undefined ? (
          <TextPreview content={preview.content} fileName={file.name} />
        ) : null

      case 'pdf':
        return previewUrl ? (
          <PDFPreview key={previewUrl} url={previewUrl} fileName={file.name} />
        ) : null

      case 'video':
        return previewUrl ? (
          <MediaPreview key={previewUrl} url={previewUrl} fileName={file.name} type="video" />
        ) : null

      case 'audio':
        return previewUrl ? (
          <MediaPreview key={previewUrl} url={previewUrl} fileName={file.name} type="audio" />
        ) : null

      default:
        return (
          <div className="flex items-center justify-center h-full min-h-0 select-none">
            <div className="text-center">
              <Icons.eye className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Preview not available for this file type
              </p>
            </div>
          </div>
        )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-5xl h-[80vh] overflow-hidden flex flex-col border-border shadow-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2 leading-normal py-1 min-w-0">
            <Icons.file className="h-5 w-5 flex-shrink-0" />
            <span className="truncate">{file.name}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">File preview</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 flex-1 min-h-0 overflow-hidden">
          <dl className="preview-metadata border-b pb-4">
            <div><dt>Size</dt><dd>{formatFileSize(file.size)}</dd></div>
            <div><dt>Type</dt><dd>{getFileTypeLabel(file.name, file.contentType)}</dd></div>
            <div><dt>Modified</dt><dd>{file.lastModified?.toLocaleDateString() || '—'}</dd></div>
            <div className="min-w-0 truncate" title={file.key}><dt>Key</dt><dd>{file.key}</dd></div>
          </dl>

          {/* Preview Area */}
          <div className="flex-1 overflow-hidden min-h-0">
            {renderPreview()}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
