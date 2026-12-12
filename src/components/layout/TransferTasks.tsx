import { useTranslation } from 'react-i18next'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { useAppStore } from '@/stores/app-store'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/ui/icons'
import { Progress } from '@/components/ui/progress'
import { toast } from '@/hooks/use-toast'
import { formatTransferSpeed } from '@/lib/file'

export function TransferTasks() {
  const { t } = useTranslation()
  const uploads = useAppStore(state => state.uploads)
  const activeUploadCount = uploads.filter(task => task.status === 'pending' || task.status === 'uploading').length
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="ghost" size="sm" className="relative h-8 w-8 p-0" title={t('fileManager.tasks')} aria-label={t('fileManager.tasks')}>
          <Icons.clipboard className="h-4 w-4" />
          {activeUploadCount > 0 && (
            <span className="absolute top-0 right-0 bg-primary text-primary-foreground rounded-full h-3.5 min-w-[14px] px-1 text-[9px] leading-none flex items-center justify-center">
              {activeUploadCount}
            </span>
          )}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
      <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-[360px] max-w-[calc(100vw-2rem)] border border-border bg-background rounded-md p-0 shadow-lg select-none">
        <div className="px-3 py-2 border-b border-border sticky top-0 bg-background z-10">
          <div className="text-sm font-medium flex items-center">
            <Icons.clipboard className="h-4 w-4 mr-2" /> {t('fileManager.tasks')}
          </div>
        </div>
        <div className="max-h-[min(420px,70vh)] overflow-auto p-3">
          {(!uploads || uploads.length === 0) ? (
            <div className="text-sm text-muted-foreground p-2">{t('fileManager.noTasks')}</div>
          ) : (
            <div className="space-y-3">
              {uploads.slice().reverse().map((u) => (
                <div key={u.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 truncate min-w-0 mr-2">
                      {u.type === 'download' ? (
                        <Icons.download className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                      ) : (
                        <Icons.upload className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate" title={u.name}>{u.name}</span>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0 tabular-nums">
                      <span className="text-muted-foreground">{u.progress}%</span>

                      {u.status === 'uploading' && (
                        <button
                          className="text-muted-foreground hover:text-foreground p-1"
                          title={t('fileManager.pause')}
                          onClick={async (e) => {
                            e.stopPropagation()
                            await useAppStore.getState().pauseUpload(u.id)
                          }}
                        >
                          <Icons.pause className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {u.status === 'paused' && (
                        <button
                          className="text-primary hover:text-primary/80 p-1"
                          onClick={async (e) => {
                            e.stopPropagation()
                            await useAppStore.getState().resumeUpload(u.id)
                          }}
                          title={t('fileManager.resume')}
                        >
                          <Icons.play className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {u.status === 'error' && !u.id.startsWith('local-') && (
                        <button
                          className="text-primary hover:text-primary/80 p-1"
                          onClick={async (e) => {
                            e.stopPropagation()
                            await useAppStore.getState().resumeUpload(u.id)
                          }}
                          title={t('fileManager.retry')}
                        >
                          <Icons.refresh className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {(u.status === 'uploading' || u.status === 'pending' || u.status === 'error' || u.status === 'paused') && (
                        <button
                          className="text-destructive hover:text-destructive/80 p-1"
                          onClick={async (e) => {
                            e.stopPropagation()
                            await useAppStore.getState().cancelUpload(u.id)
                          }}
                          title={t('common.cancel')}
                        >
                          <Icons.x className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {u.status === 'completed' && (
                        <button
                          className="text-muted-foreground hover:text-foreground p-1"
                          onClick={async (e) => {
                            e.stopPropagation()
                            try { await useAppStore.getState().removeUpload(u.id) }
                            catch (error) { toast({ title: t('fileManager.dismissFailed'), description: String(error), variant: 'destructive' }) }
                          }}
                          title={t('fileManager.dismiss')}
                        >
                          <Icons.x className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <Progress value={u.progress} className="h-1" />
                  {u.status === 'error' ? (
                    <div className="flex items-center text-xs text-destructive">
                      <Icons.error className="h-3.5 w-3.5 mr-1 flex-shrink-0" />
                      <span className="truncate" title={u.error || t(u.type === 'download' ? 'fileManager.downloadFailed' : 'fileManager.uploadFailed')}>
                        {u.error || t(u.type === 'download' ? 'fileManager.downloadFailed' : 'fileManager.uploadFailed')}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="capitalize">{t(`fileManager.status.${u.type === 'download' && u.status === 'uploading' ? 'downloading' : u.status}`)}</span>
                      <span>{formatTransferSpeed(u.speedBps)}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
