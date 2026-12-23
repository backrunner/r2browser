import { useTranslation } from 'react-i18next';
import { Icons } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import type { UpdateStatus } from '@/hooks/use-updater';

interface UpdateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  status: UpdateStatus;
  onUpdate: () => void;
  onOpenRelease: () => void;
  onCheckForUpdates: () => void;
}

export function UpdateDialog({
  open,
  onOpenChange,
  status,
  onUpdate,
  onOpenRelease,
  onCheckForUpdates,
}: UpdateDialogProps) {
  const { t } = useTranslation();
  const channelLabel = status.channel === 'beta' ? t('update.channelBeta') : t('update.channelStable');
  const progressLabel = status.totalBytes
    ? `${Math.round(status.downloadProgress ?? 0)}%`
    : t('update.preparing');

  const manual = status.updateInfo?.manualInstall;
  const notes = status.updateInfo?.body;
  const generatedNotes = notes?.startsWith('See https://github.com/');
  const description = status.error
    ? t('update.errorDesc')
    : status.checking
      ? t('update.checkingDesc', { channel: channelLabel })
      : status.downloading
        ? t('update.downloadingDesc')
        : status.readyToInstall
          ? t('update.readyDesc')
          : status.available
            ? t(manual ? 'update.manualDesc' : 'update.availableDesc', { channel: channelLabel })
            : t('update.upToDateDesc', { channel: channelLabel });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Icons.download className="h-5 w-5" />
            {t('update.title')}
          </DialogTitle>
          <DialogDescription>
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="border-b pb-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{t('update.updateChannel')}</span>
              <span className="font-medium">{channelLabel}</span>
            </div>
          </div>

          {(status.available || status.downloading || status.readyToInstall) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{t('update.currentVersion')}</span>
                <span className="font-medium">{status.currentVersion}</span>
              </div>
              {status.latestVersion && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t('update.latestVersion')}</span>
                  <span className="font-medium text-green-600 dark:text-green-400">
                    {status.latestVersion}
                  </span>
                </div>
              )}
            </div>
          )}

          {status.available && !status.downloading && !status.readyToInstall && (
            <div className="space-y-2">
              {!manual && (
                <Button variant="link" className="h-auto p-0" onClick={onOpenRelease}>
                  {t('update.releaseNotes')}
                  <Icons.externalLink className="ml-1 h-3.5 w-3.5" />
                </Button>
              )}
              {notes && !generatedNotes && (
                <p className="max-h-28 overflow-auto whitespace-pre-wrap break-words text-sm text-muted-foreground">
                  {notes}
                </p>
              )}
            </div>
          )}

          {status.downloading && (
            <div className="space-y-2">
              <Progress value={status.downloadProgress ?? undefined} className="h-2" />
              <p className="text-center text-xs text-muted-foreground">{progressLabel}</p>
            </div>
          )}

          {status.readyToInstall && (
            <div className="flex items-center justify-center py-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-500/10">
                <Icons.check className="h-5 w-5 text-green-600 dark:text-green-400" />
              </div>
            </div>
          )}

          {status.error && (
            <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              <div className="flex items-start gap-2">
                <Icons.alertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span className="min-w-0 break-words">{status.error === 'openReleaseFailed' ? t('update.openReleaseFailed') : status.error}</span>
              </div>
            </div>
          )}

          {!status.checking && !status.available && !status.error && (
            <div className="flex items-center justify-center py-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                <Icons.check className="h-5 w-5 text-primary" />
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="flex gap-2 sm:gap-2">
          {status.readyToInstall ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t('update.later')}
              </Button>
              <Button onClick={onUpdate} className="flex items-center gap-2">
                <Icons.refresh className="h-4 w-4" />
                {t('update.restartNow')}
              </Button>
            </>
          ) : status.available && !status.downloading ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button onClick={onUpdate} className="flex items-center gap-2">
                {manual ? <Icons.externalLink className="h-4 w-4" /> : <Icons.download className="h-4 w-4" />}
                {t(manual ? 'update.openRelease' : 'update.downloadAndRestart')}
              </Button>
            </>
          ) : status.downloading ? (
            <Button disabled className="w-full">
              <Icons.loader className="mr-2 h-4 w-4 animate-spin" />
              {t('update.downloading')}
            </Button>
          ) : status.checking ? (
            <Button disabled className="w-full">
              <Icons.loader className="mr-2 h-4 w-4 animate-spin" />
              {t('update.checking')}
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.close')}
              </Button>
              <Button onClick={onCheckForUpdates} className="flex items-center gap-2">
                <Icons.refresh className="h-4 w-4" />
                {t('update.checkAgain')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
