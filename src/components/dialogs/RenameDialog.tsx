import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Icons } from '@/components/ui/icons'

interface RenameDialogProps {
  file: { name: string; key: string } | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onRename: (newName: string) => Promise<void>
}

export function RenameDialog({ file, open, onOpenChange, onRename }: RenameDialogProps) {
  const { t } = useTranslation()
  const [newName, setNewName] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (file && open) {
      setNewName(file.name)
      setError(null)
    }
  }, [file, open])

  const handleRename = async () => {
    if (isSubmitting) return
    if (!newName.trim()) {
      setError(t('renameDialog.emptyName'))
      return
    }

    if (newName.trim() === file?.name) {
      setError(t('renameDialog.sameName'))
      return
    }

    if (newName.includes('/') || newName.includes('\\')) {
      setError(t('renameDialog.invalidChars'))
      return
    }

    setIsSubmitting(true)
    try {
      await onRename(newName.trim())
      onOpenChange(false)
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally { setIsSubmitting(false) }
  }

  if (!file) return null

  return (
    <Dialog open={open} onOpenChange={next => { if (!isSubmitting) onOpenChange(next) }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Icons.edit className="h-5 w-5" />
            {t('renameDialog.title')}
          </DialogTitle>
        </DialogHeader>

        <form
          id="rename-file-form"
          onSubmit={(e) => {
            e.preventDefault()
            void handleRename()
          }}
          className="space-y-4 py-1"
        >
          <div className="space-y-2">
            <label htmlFor="name" className="block text-sm font-medium break-all select-none">
              {t('renameDialog.currentName', { name: file.name })}
            </label>
            <Input
              id="name"
              value={newName}
              disabled={isSubmitting}
              onChange={(e) => {
                setNewName(e.target.value)
                setError(null)
              }}
              placeholder={t('renameDialog.newName')}
              autoFocus
            />
            {error && (
              <p className="text-sm text-destructive flex items-center gap-1 select-none">
                <Icons.warning className="h-3.5 w-3.5" />
                {error}
              </p>
            )}
          </div>
        </form>

        <DialogFooter>
          <Button variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form="rename-file-form"
            disabled={isSubmitting || !newName.trim() || newName.trim() === file.name}
          >
            {t('common.rename')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
