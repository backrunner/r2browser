import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDropzone } from 'react-dropzone'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/ui/icons'
import { logError } from '../../lib/logger'
import { formatFileSize } from '@/lib/file'

interface FileUploadDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentPath: string
  onUpload: (files: File[], path: string) => Promise<void>
}

export function FileUploadDialog({
  open,
  onOpenChange,
  currentPath,
  onUpload,
}: FileUploadDialogProps) {
  const { t } = useTranslation()
  const [error, setError] = useState<string | null>(null)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [isUploading, setIsUploading] = useState(false)

  const onDrop = useCallback((acceptedFiles: File[]) => {
    setSelectedFiles(prev => [...prev, ...acceptedFiles])
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: true,
  })

  const removeFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index))
  }

  const handleUpload = async () => {
    if (selectedFiles.length === 0) return

    setError(null)
    setIsUploading(true)

    try {
      // Call the actual upload function - progress will be tracked by app store
      await onUpload(selectedFiles, currentPath)

      // Reset state on success
      setSelectedFiles([])
      onOpenChange(false)
    } catch (error) {
      await logError(error, 'Upload failed', 'file-upload-dialog')
      setError(error instanceof Error ? error.message : String(error))
      // Keep dialog open on error so user can retry
    } finally {
      setIsUploading(false)
    }
  }

  const handleCancel = () => {
    setSelectedFiles([])
    setIsUploading(false)
    onOpenChange(false)
  }

  const totalFiles = selectedFiles.length

  return (
    <Dialog open={open} onOpenChange={value => { if (!isUploading) onOpenChange(value) }}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>{t('upload.title')}</DialogTitle>
          <DialogDescription>
            {currentPath ? t('upload.uploadTo', { path: currentPath }) : t('upload.uploadToRoot')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!isUploading && (
            <div
              {...getRootProps()}
              className={`border border-dashed rounded-lg px-6 py-10 text-center cursor-pointer transition-colors ${
                isDragActive
                  ? 'border-primary bg-primary/10'
                  : 'border-muted-foreground/25 hover:border-muted-foreground/50'
              }`}
            >
              <input {...getInputProps()} />
              <Icons.upload className="h-7 w-7 mx-auto mb-3 text-muted-foreground" />
              {isDragActive ? (
                <p>{t('upload.dropHere')}</p>
              ) : (
                <div>
                  <p className="text-sm font-medium">{t('upload.dragAndDrop')}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {t('upload.orClick')}
                  </p>
                </div>
              )}
            </div>
          )}

          {selectedFiles.length > 0 && (
            <div className="max-h-60 overflow-y-auto space-y-2">
              <h4 className="font-medium">{t('upload.selectedFiles', { count: selectedFiles.length })}</h4>
              {selectedFiles.map((file, index) => (
                <div
                  key={`${file.name}-${index}`}
                  className="flex items-center space-x-3 py-2 border-b border-border/60"
                >
                  <Icons.file className="h-4 w-4 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatFileSize(file.size)}
                    </p>
                  </div>
                  {!isUploading && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeFile(index)}
                      className="h-8 w-8 p-0"
                      aria-label={`${t('common.delete')} ${file.name}`}
                    >
                      <Icons.x className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          {isUploading && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span>{t('upload.uploadingCount', { count: totalFiles })}</span>
                <span className="text-muted-foreground">{t('upload.checkProgress')}</span>
              </div>
            </div>
          )}
        </div>

        {error && <p role="alert" className="text-sm text-destructive break-words">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={handleCancel} disabled={isUploading}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={handleUpload}
            disabled={selectedFiles.length === 0 || isUploading}
          >
            {isUploading ? (
              <>
                <Icons.loading className="h-4 w-4 mr-2 animate-spin" />
                {t('upload.uploading')}
              </>
            ) : (
              <>
                <Icons.upload className="h-4 w-4 mr-2" />
                {t('upload.uploadButton', { count: selectedFiles.length })}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}