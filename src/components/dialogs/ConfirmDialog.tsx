import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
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

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'default' | 'destructive'
  onConfirm: () => void | Promise<void>
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = 'destructive',
  onConfirm,
}: ConfirmDialogProps) {
  const { t } = useTranslation()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setError(null)
      setIsSubmitting(false)
    }
  }, [open])

  const handleConfirm = async () => {
    if (isSubmitting) return
    setIsSubmitting(true)
    setError(null)
    try {
      await onConfirm()
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!isSubmitting) onOpenChange(next) }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 select-none">
            {variant === 'destructive' && (
              <Icons.warning className="h-5 w-5 text-destructive shrink-0" />
            )}
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="pt-2 select-none">
            {description}
          </DialogDescription>
        </DialogHeader>

        {error && <p role="alert" className="text-sm text-destructive break-words">{error}</p>}

        <DialogFooter className="mt-2">
          <Button
            variant="outline"
            autoFocus={variant === 'destructive'}
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button
            variant={variant}
            disabled={isSubmitting}
            onClick={handleConfirm}
          >
            {isSubmitting && <Icons.loading className="h-4 w-4 mr-2 animate-spin" />}
            {!isSubmitting && variant === 'destructive' && <Icons.delete className="h-4 w-4 mr-2" />}
            {confirmLabel ?? t('common.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
