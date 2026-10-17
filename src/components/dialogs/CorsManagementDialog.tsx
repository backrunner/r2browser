import { useShallow } from 'zustand/react/shallow'
import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogDescription,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Icons } from '@/components/ui/icons'
import { useAppStore } from '@/stores/app-store'
import { BucketInfo, CorsRule } from '@/types'
import { Checkbox } from '@/components/ui/checkbox'

interface CorsManagementDialogProps {
  bucket: BucketInfo | null
  open: boolean
  onClose: () => void
}

export function CorsManagementDialog({ bucket, open, onClose }: CorsManagementDialogProps) {
  const { t } = useTranslation()
  const { getBucketCors, updateBucketCors } = useAppStore(useShallow(state => ({
    getBucketCors: state.getBucketCors,
    updateBucketCors: state.updateBucketCors,
  })))
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [corsRules, setCorsRules] = useState<CorsRule[]>([])

  const loadCorsRules = useCallback(async () => {
    if (!bucket) return

    setIsLoading(true)
    setError(null)

    try {
      const corsConfig = await getBucketCors(bucket.name)
      setCorsRules(corsConfig.cors_rules || [])
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err)
      // If no CORS rules exist, that's okay
      if (errorMessage.toLowerCase().includes('not found') ||
          errorMessage.toLowerCase().includes('no cors')) {
        setCorsRules([])
      } else {
        setError(`Failed to load CORS rules: ${errorMessage}`)
      }
    } finally {
      setIsLoading(false)
    }
  }, [bucket, getBucketCors])

  useEffect(() => {
    if (open && bucket) {
      void loadCorsRules()
    }
  }, [bucket, loadCorsRules, open])

  const addRule = () => {
    setCorsRules((previousRules) => [
      ...previousRules,
      {
        allowed_origins: ['*'],
        allowed_methods: ['GET'],
        allowed_headers: ['*'],
        exposed_headers: [],
        max_age_seconds: 3600,
      },
    ])
  }

  const removeRule = (index: number) => {
    setCorsRules((previousRules) => previousRules.filter((_, i) => i !== index))
  }

  const updateRule = <K extends keyof CorsRule>(index: number, field: K, value: CorsRule[K]) => {
    setCorsRules((previousRules) => previousRules.map((rule, ruleIndex) => (
      ruleIndex === index
        ? { ...rule, [field]: value }
        : rule
    )))
  }

  const handleSave = async () => {
    if (!bucket) return

    if (corsRules.some(rule => !rule.allowed_origins.some(origin => origin.trim()) || rule.allowed_methods.length === 0 || (rule.max_age_seconds !== undefined && (!Number.isInteger(rule.max_age_seconds) || rule.max_age_seconds < 0)))) {
      setError(t('cors.invalidRule'))
      return
    }
    setIsSaving(true)
    setError(null)

    try {
      await updateBucketCors(bucket.name, { cors_rules: corsRules.map(rule => ({ ...rule, allowed_origins: rule.allowed_origins.map(value => value.trim()).filter(Boolean), allowed_headers: rule.allowed_headers.map(value => value.trim()).filter(Boolean) })) })
      onClose()
    } catch (err) {
      setError(`Failed to update CORS rules: ${err}`)
    } finally {
      setIsSaving(false)
    }
  }

  const httpMethods = ['GET', 'PUT', 'POST', 'DELETE', 'HEAD']

  return (
    <Dialog open={open} onOpenChange={value => { if (!value && !isSaving) onClose() }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Icons.settings className="h-5 w-5" />
            <span>{t('cors.heading')}</span>
          </DialogTitle>
          <DialogDescription className="truncate">{bucket?.name}</DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-auto space-y-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Icons.loading className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              {corsRules.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Icons.info className="h-8 w-8 mx-auto mb-2 opacity-40" />
                  <p className="text-sm">{t('cors.noRules')}</p>
                  <p className="text-xs mt-1">{t('cors.noRulesDescription')}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {corsRules.map((rule, index) => (
                    <div
                      key={index}
                      className="space-y-4 border-b border-border pb-5 last:border-0"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="font-medium text-sm">{t('cors.ruleNumber', { number: index + 1 })}</h4>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeRule(index)}
                          aria-label={`${t('common.delete')} ${t('cors.ruleNumber', { number: index + 1 })}`}
                          className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                        >
                          <Icons.delete className="h-4 w-4" />
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2 sm:col-span-2">
                          <Label htmlFor={`cors-origins-${index}`} className="text-xs">{t('cors.allowedOrigins')}</Label>
                          <Input
                            id={`cors-origins-${index}`}
                            value={rule.allowed_origins.join(', ')}
                            onChange={(e) =>
                              updateRule(
                                index,
                                'allowed_origins',
                                e.target.value.split(',').map((s) => s.trim())
                              )
                            }
                            placeholder="https://example.com, *"
                            className="text-sm"
                          />
                        </div>

                        <div className="space-y-2 sm:col-span-2">
                          <Label className="text-xs">{t('cors.allowedMethods')}</Label>
                          <div className="flex flex-wrap gap-3">
                            {httpMethods.map((method) => (
                              <label
                                key={method}
                                className="flex items-center space-x-2 cursor-pointer"
                              >
                                <Checkbox
                                  checked={rule.allowed_methods.includes(method)}
                                  onCheckedChange={(checked) => {
                                    const methods = checked
                                      ? [...rule.allowed_methods, method]
                                      : rule.allowed_methods.filter((m) => m !== method)
                                    updateRule(index, 'allowed_methods', methods)
                                  }}
                                />
                                <span className="text-sm">{method}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor={`cors-headers-${index}`} className="text-xs">{t('cors.allowedHeaders')}</Label>
                          <Input
                            id={`cors-headers-${index}`}
                            value={rule.allowed_headers.join(', ')}
                            onChange={(e) =>
                              updateRule(
                                index,
                                'allowed_headers',
                                e.target.value.split(',').map((s) => s.trim())
                              )
                            }
                            placeholder="Content-Type, Authorization, *"
                            className="text-sm"
                          />
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor={`cors-age-${index}`} className="text-xs">{t('cors.maxAge')}</Label>
                          <Input
                            type="number"
                            id={`cors-age-${index}`}
                            value={rule.max_age_seconds ?? ''}
                            min={0}
                            onChange={(e) =>
                              updateRule(index, 'max_age_seconds', e.target.value === '' ? undefined : Number(e.target.value))
                            }
                            className="text-sm"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {error && (
            <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 flex items-start gap-2">
              <Icons.error className="h-5 w-5 text-destructive flex-shrink-0 mt-0.5" />
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            {t('common.cancel')}
          </Button>
          <Button variant="outline" onClick={addRule} disabled={isLoading || isSaving}>
            <Icons.plus className="h-4 w-4 mr-2" />
            {t('cors.addRule')}
          </Button>
          <Button onClick={handleSave} disabled={isLoading || isSaving}>
            {isSaving && <Icons.loading className="h-4 w-4 animate-spin mr-2" />}
            {isSaving ? t('common.saving') : t('cors.saveChanges')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
