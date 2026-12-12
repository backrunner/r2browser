import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/ui/icons'
import { Checkbox } from '@/components/ui/checkbox'
import { formatFileSize, formatDate } from '@/lib/file'

export type ConflictResolution = 'skip' | 'overwrite' | 'rename' | 'cancel'

export interface FileConflict {
  sourceFile: {
    name: string
    size?: number
    lastModified?: Date
  }
  existingFile: {
    name: string
    size?: number
    lastModified?: Date
  }
  suggestedName: string
}

interface FileConflictDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  conflicts: FileConflict[]
  currentIndex: number
  onResolve: (resolution: ConflictResolution, applyToAll: boolean) => Promise<void>
}

export function FileConflictDialog({
  open,
  onOpenChange,
  conflicts,
  currentIndex,
  onResolve,
}: FileConflictDialogProps) {
  const { t, i18n } = useTranslation()
  const [applyToAll, setApplyToAll] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const conflict = conflicts[currentIndex]
  const hasMultiple = conflicts.length > 1
  const remaining = conflicts.length - currentIndex

  if (!conflict) return null

  const handleResolve = async (resolution: ConflictResolution) => {
    if (pending) return
    setPending(true)
    setError(null)
    try {
      await onResolve(resolution, applyToAll)
      setApplyToAll(false)
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally { setPending(false) }
  }

  return (
    <Dialog open={open} onOpenChange={value => { if (!pending) onOpenChange(value) }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 select-none">
            <Icons.warning className="h-5 w-5 text-amber-500" />
            {t('conflict.title')}
          </DialogTitle>
          <DialogDescription className="pt-2 select-none">
            {hasMultiple && (
              <span className="text-xs text-muted-foreground mb-2 block">
                {t('conflict.progress', { current: currentIndex + 1, total: conflicts.length, remaining })}
              </span>
            )}
            {t('conflict.description', { name: conflict.existingFile.name })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* Existing file info */}
          <div className="border-b pb-4">
            <div className="text-xs font-medium text-muted-foreground mb-2">{t('conflict.existingFile')}</div>
            <div className="flex items-start gap-3">
              <Icons.file className="h-5 w-5 text-muted-foreground flex-shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="font-medium text-sm truncate">{conflict.existingFile.name}</div>
                <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3">
                  {conflict.existingFile.size !== undefined && (
                    <span>{formatFileSize(conflict.existingFile.size)}</span>
                  )}
                  {conflict.existingFile.lastModified && (
                    <span>{formatDate(conflict.existingFile.lastModified, i18n.resolvedLanguage)}</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Source file info */}
          <div className="border-b pb-4">
            <div className="text-xs font-medium text-muted-foreground mb-2">{t('conflict.newFile')}</div>
            <div className="flex items-start gap-3">
              <Icons.upload className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="font-medium text-sm truncate">{conflict.sourceFile.name}</div>
                <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3">
                  {conflict.sourceFile.size !== undefined && (
                    <span>{formatFileSize(conflict.sourceFile.size)}</span>
                  )}
                  {conflict.sourceFile.lastModified && (
                    <span>{formatDate(conflict.sourceFile.lastModified, i18n.resolvedLanguage)}</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Apply to all checkbox */}
          {hasMultiple && (
            <div className="flex items-center space-x-2 pt-2">
              <Checkbox
                id="applyToAll"
                checked={applyToAll}
                disabled={pending}
                onCheckedChange={(checked) => setApplyToAll(checked === true)}
              />
              <label
                htmlFor="applyToAll"
                className="text-sm text-muted-foreground cursor-pointer select-none"
              >
                {t('conflict.applyToAll', { count: remaining })}
              </label>
            </div>
          )}
        </div>

        {error && <p role="alert" className="text-sm text-destructive break-words">{error}</p>}
        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button disabled={pending} variant="outline" onClick={() => void handleResolve('cancel')} className="sm:mr-auto">
            {t('common.cancel')}
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending} variant="outline" onClick={() => void handleResolve('skip')}>
              {t('conflict.skip')}
            </Button>
            <Button disabled={pending} variant="outline" onClick={() => void handleResolve('rename')}>
              {t('conflict.keepBoth')}
            </Button>
            <Button disabled={pending} variant="default" onClick={() => void handleResolve('overwrite')}>
              {t('conflict.replace')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
