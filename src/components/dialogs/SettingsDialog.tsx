import { useShallow } from 'zustand/react/shallow'
import appIcon from '@/assets/app-icon.png'
import { Icons } from '@/components/ui/icons'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { useTheme } from '@/providers/ThemeProvider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePreferencesStore } from '@/stores/preferences-store'
import { useAppStore } from '@/stores/app-store'
import { toast } from '@/hooks/use-toast'
import { useState, useEffect, useCallback } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { useTranslation } from 'react-i18next'
import { supportedLanguages } from '@/i18n'
import { StorageSyncStatus } from '@/types'

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCheckForUpdates?: () => void
}

export function SettingsDialog({ open, onOpenChange, onCheckForUpdates }: SettingsDialogProps) {
  const { t, i18n } = useTranslation()
  const { theme, setTheme } = useTheme()

  const openProjectLink = async (target: 'github' | 'en' | 'zh') => {
    try {
      await invoke('open_project_website', { target })
    } catch (error) {
      toast({ title: t('common.error'), description: String(error), variant: 'destructive' })
    }
  }

  const {
    appInfo,
    currentSession,
    currentProfile,
    loadSessions,
    loadProfiles,
    loadSessionStats,
    setCurrentSession,
    setCurrentProfile,
  } = useAppStore(useShallow(state => ({
    appInfo: state.appInfo,
    currentSession: state.currentSession,
    currentProfile: state.currentProfile,
    loadSessions: state.loadSessions,
    loadProfiles: state.loadProfiles,
    loadSessionStats: state.loadSessionStats,
    setCurrentSession: state.setCurrentSession,
    setCurrentProfile: state.setCurrentProfile,
  })))
  const {
    updateChannel,
    setUpdateChannel,
    downloadFolder,
    askDownloadLocation,
    setDownloadFolder,
    setAskDownloadLocation,
    defaultViewMode,
    setDefaultViewMode,
    confirmDelete,
    setConfirmDelete,
    confirmOverwrite,
    setConfirmOverwrite,
    maxConcurrentUploads,
    setMaxConcurrentUploads,
    maxConcurrentDownloads,
    setMaxConcurrentDownloads,
  } = usePreferencesStore(useShallow(state => ({
    updateChannel: state.updateChannel,
    setUpdateChannel: state.setUpdateChannel,
    downloadFolder: state.downloadFolder,
    askDownloadLocation: state.askDownloadLocation,
    setDownloadFolder: state.setDownloadFolder,
    setAskDownloadLocation: state.setAskDownloadLocation,
    defaultViewMode: state.defaultViewMode,
    setDefaultViewMode: state.setDefaultViewMode,
    confirmDelete: state.confirmDelete,
    setConfirmDelete: state.setConfirmDelete,
    confirmOverwrite: state.confirmOverwrite,
    setConfirmOverwrite: state.setConfirmOverwrite,
    maxConcurrentUploads: state.maxConcurrentUploads,
    setMaxConcurrentUploads: state.setMaxConcurrentUploads,
    maxConcurrentDownloads: state.maxConcurrentDownloads,
    setMaxConcurrentDownloads: state.setMaxConcurrentDownloads,
  })))
  const [systemDownloadFolder, setSystemDownloadFolder] = useState<string>('')
  const [storageSyncStatus, setStorageSyncStatus] = useState<StorageSyncStatus | null>(null)
  const [storageSyncLoading, setStorageSyncLoading] = useState(false)
  const [storageSyncSaving, setStorageSyncSaving] = useState(false)

  const loadStorageSyncStatus = useCallback(async () => {
    setStorageSyncLoading(true)
    try {
      const status = await invoke<StorageSyncStatus>('get_storage_sync_status')
      setStorageSyncStatus(status)
    } catch {
      setStorageSyncStatus(null)
      toast({
        title: t('common.error'),
        description: t('settings.storageSyncLoadFailed'),
        variant: 'destructive',
      })
    } finally {
      setStorageSyncLoading(false)
    }
  }, [t])

  useEffect(() => {
    // Get system default download folder when dialog opens
    if (open) {
      invoke<string>('get_download_folder')
        .then((folder: string) => setSystemDownloadFolder(folder))
        .catch(() => setSystemDownloadFolder(''))
      void loadStorageSyncStatus()
    }
  }, [loadStorageSyncStatus, open])

  const handleStorageSyncToggle = async (enabled: boolean) => {
    if (!storageSyncStatus?.supportsIcloudSync) {
      return
    }

    setStorageSyncSaving(true)

    try {
      const status = await invoke<StorageSyncStatus>('set_storage_sync_enabled', { enabled })
      setStorageSyncStatus(status)

      const previousSessionId = currentSession?.id ?? null
      const previousProfileId = currentProfile?.id ?? null

      await Promise.all([loadSessions(), loadProfiles(), loadSessionStats()])

      const store = useAppStore.getState()

      if (
        previousSessionId &&
        !store.sessions.some((session) => session.id === previousSessionId)
      ) {
        setCurrentSession(null)
      }

      if (
        previousProfileId &&
        !store.profiles.some((profile) => profile.id === previousProfileId)
      ) {
        setCurrentProfile(null)
      }

      toast({
        title: t('settings.storageSyncSaved'),
        description:
          enabled && !status.icloudAvailable
            ? t('settings.storageSyncWaitingForIcloud')
            : status.usingIcloudStorage
              ? t('settings.storageSyncEnabledMessage')
              : t('settings.storageSyncDisabledMessage'),
      })
    } catch (error) {
      toast({
        title: t('common.error'),
        description: error instanceof Error ? error.message : String(error),
        variant: 'destructive',
      })
      await loadStorageSyncStatus()
    } finally {
      setStorageSyncSaving(false)
    }
  }

  const chooseDownloadFolder = async () => {
    try {
      const { open: choose } = await import('@tauri-apps/plugin-dialog')
      const selected = await choose({ directory: true, multiple: false, defaultPath: downloadFolder || systemDownloadFolder })
      if (typeof selected === 'string') setDownloadFolder(selected)
    } catch (error) {
      toast({ title: t('common.error'), description: String(error), variant: 'destructive' })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="settings-dialog max-w-3xl h-[600px] p-0 overflow-hidden flex flex-col gap-0">
        <DialogHeader className="px-6 py-5 border-b">
          <DialogTitle>{t('settings.title')}</DialogTitle>
          <DialogDescription>{t('settings.subtitle')}</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="general" orientation="vertical" className="settings-layout flex-1 min-h-0">
          <TabsList className="settings-nav">
            <TabsTrigger value="general"><Icons.settings />{t('settings.general')}</TabsTrigger>
            <TabsTrigger value="appearance"><Icons.sun />{t('settings.appearance')}</TabsTrigger>
            <TabsTrigger value="downloads"><Icons.download />{t('settings.downloads')}</TabsTrigger>
            <TabsTrigger value="about"><Icons.info />{t('settings.about')}</TabsTrigger>
          </TabsList>
          <div className="settings-panels min-w-0 overflow-y-auto px-6 py-5">
            <TabsContent value="general" className="mt-0 space-y-6">
              <SettingsSection title={t('settings.defaultView')}>
                <div className="choice-group" role="group" aria-label={t('settings.defaultView')}>
                  <button
                    aria-pressed={defaultViewMode === 'list'}
                    onClick={() => {
                      setDefaultViewMode('list')
                      useAppStore.getState().setViewMode('list')
                    }}
                  >
                    <Icons.list />{t('fileManager.listView')}
                  </button>
                  <button
                    aria-pressed={defaultViewMode === 'grid'}
                    onClick={() => {
                      setDefaultViewMode('grid')
                      useAppStore.getState().setViewMode('grid')
                    }}
                  >
                    <Icons.grid />{t('fileManager.gridView')}
                  </button>
                </div>
              </SettingsSection>
              <SettingsSection title={t('settings.storageSync')}>
                <SettingsRow title={t('settings.enableIcloudSync')} description={t('settings.enableIcloudSyncDescription')}>
                  <Switch aria-label={t('settings.enableIcloudSync')} checked={storageSyncStatus?.icloudSyncEnabled ?? false} disabled={storageSyncLoading || storageSyncSaving || !storageSyncStatus?.supportsIcloudSync} onCheckedChange={handleStorageSyncToggle} />
                </SettingsRow>
                <div className="text-xs text-muted-foreground leading-relaxed">
                  {storageSyncLoading ? t('common.loading') : !storageSyncStatus ? t('settings.storageSyncLoadFailed') : !storageSyncStatus.supportsIcloudSync ? t('settings.storageSyncUnsupported') : storageSyncStatus.icloudSyncEnabled && !storageSyncStatus.icloudAvailable ? t('settings.storageSyncUnavailable') : storageSyncStatus.usingIcloudStorage ? t('settings.storageSyncActive') : t('settings.storageSyncLocalOnly')}
                </div>
                {storageSyncStatus && <details className="storage-details">
                  <summary>{t('settings.currentStorageLocation')}<span>{storageSyncStatus.usingIcloudStorage ? t('settings.storageModeIcloud') : t('settings.storageModeLocal')}</span></summary>
                  <dl>
                    <dt>{t('settings.currentStorageLocation')}</dt><dd>{storageSyncStatus.activeStoragePath}</dd>
                    <dt>{t('settings.localStorageLocation')}</dt><dd>{storageSyncStatus.localStoragePath}</dd>
                    <dt>{t('settings.icloudStorageLocation')}</dt><dd>{storageSyncStatus.icloudStoragePath ?? t('settings.icloudUnavailable')}</dd>
                  </dl>
                </details>}
              </SettingsSection>
              <SettingsSection title={t('settings.confirmations')}>
                <SettingsRow title={t('settings.confirmDelete')} description={t('settings.confirmDeleteDescription')}>
                  <Switch aria-label={t('settings.confirmDelete')} checked={confirmDelete} onCheckedChange={setConfirmDelete} />
                </SettingsRow>
                <SettingsRow title={t('settings.confirmOverwrite')} description={t('settings.confirmOverwriteDescription')}>
                  <Switch aria-label={t('settings.confirmOverwrite')} checked={confirmOverwrite} onCheckedChange={setConfirmOverwrite} />
                </SettingsRow>
              </SettingsSection>
            </TabsContent>
            <TabsContent value="appearance" className="mt-0 space-y-6">
              <SettingsSection title={t('settings.theme')} description={t('settings.themeDescription')}>
                <div className="choice-group" role="group" aria-label={t('settings.theme')}>
                  <button aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Icons.sun />{t('settings.themeLight')}</button>
                  <button aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Icons.moon />{t('settings.themeDark')}</button>
                  <button aria-pressed={theme === 'system'} onClick={() => setTheme('system')}><Icons.monitor />{t('settings.themeSystem')}</button>
                </div>
              </SettingsSection>
              <SettingsSection title={t('settings.language')} description={t('settings.languageDescription')}>
                <div className="choice-group" role="group" aria-label={t('settings.language')}>
                  {supportedLanguages.map(lang => <button key={lang.code} aria-pressed={i18n.resolvedLanguage === lang.code} onClick={() => void i18n.changeLanguage(lang.code)}>{lang.nativeName}</button>)}
                </div>
              </SettingsSection>
            </TabsContent>
            <TabsContent value="downloads" className="mt-0 space-y-6">
              <SettingsSection title={t('settings.downloadLocation')}>
                <SettingsRow title={t('settings.alwaysAsk')} description={t('settings.alwaysAskDescription')}>
                  <Switch aria-label={t('settings.alwaysAsk')} checked={askDownloadLocation} onCheckedChange={setAskDownloadLocation} />
                </SettingsRow>
                {!askDownloadLocation && <div className="space-y-2">
                  <div className="text-xs text-muted-foreground">{t('settings.defaultFolder')}</div>
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex-1 min-w-0 rounded-md border px-3 py-2 text-xs truncate" title={downloadFolder || systemDownloadFolder}>{downloadFolder || systemDownloadFolder || t('settings.systemDefault')}</div>
                    <Button variant="outline" size="sm" onClick={chooseDownloadFolder}>{t('settings.browse')}</Button>
                    {downloadFolder && <Button variant="ghost" size="icon" title={t('settings.systemDefault')} aria-label={t('settings.systemDefault')} onClick={() => setDownloadFolder(null)}><Icons.refresh className="h-4 w-4" /></Button>}
                  </div>
                </div>}
              </SettingsSection>
              <SettingsSection title={t('settings.transferLimits')}>
                <SettingsRow title={t('settings.maxUploads')} description={t('settings.maxUploadsDescription')}>
                  <Stepper label={t('settings.maxUploads')} value={maxConcurrentUploads} onChange={setMaxConcurrentUploads} />
                </SettingsRow>
                <SettingsRow title={t('settings.maxDownloads')} description={t('settings.maxDownloadsDescription')}>
                  <Stepper label={t('settings.maxDownloads')} value={maxConcurrentDownloads} onChange={setMaxConcurrentDownloads} />
                </SettingsRow>
              </SettingsSection>
            </TabsContent>
            <TabsContent value="about" className="mt-0 space-y-6">
              <div className="flex items-center gap-3">
                  <img src={appIcon} alt="" className="h-12 w-12 shrink-0" />
                <div><h3 className="text-base font-semibold">R2 Browser</h3><p className="text-xs text-muted-foreground mt-1">{t('settings.aboutDescription')}</p></div>
              </div>
              <SettingsSection title={t('settings.updates')}>
                <SettingsRow title={t('common.version')} description={appInfo?.version ?? __APP_VERSION__}>
                  {onCheckForUpdates && <Button variant="outline" size="sm" onClick={() => { onCheckForUpdates(); onOpenChange(false) }}>{t('settings.checkForUpdates')}</Button>}
                </SettingsRow>
                <div className="text-sm font-medium">{t('settings.updateChannel')}</div>
                <div className="choice-group" role="group" aria-label={t('settings.updateChannel')}>
                  <button aria-pressed={updateChannel === 'stable'} onClick={() => setUpdateChannel('stable')}>{t('settings.stable')}</button>
                  <button aria-pressed={updateChannel === 'beta'} onClick={() => setUpdateChannel('beta')}>{t('settings.beta')}</button>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{t(updateChannel === 'stable' ? 'settings.stableDescription' : 'settings.betaDescription')}</p>
              </SettingsSection>
              <SettingsSection title={t('settings.openSource')}>
                <p className="text-sm text-muted-foreground">{t('settings.openSourceDescription')}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => void openProjectLink(i18n.resolvedLanguage === 'zh' ? 'zh' : 'en')}>
                    {t('settings.website')}<Icons.externalLink className="ml-2 h-3.5 w-3.5" />
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void openProjectLink('github')}>
                    {t('settings.viewOnGithub')}<Icons.externalLink className="ml-2 h-3.5 w-3.5" />
                  </Button>
                </div>
              </SettingsSection>
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

function SettingsSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return <section className="space-y-3"><div><h3 className="text-sm font-semibold">{title}</h3>{description && <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{description}</p>}</div>{children}</section>
}

function SettingsRow({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return <div className="settings-row"><div className="min-w-0"><div className="text-sm">{title}</div>{description && <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{description}</p>}</div><div className="shrink-0">{children}</div></div>
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <div className="flex items-center gap-1"><Button variant="outline" size="sm" className="h-7 w-7 p-0" aria-label={`${label} −`} disabled={value <= 1} onClick={() => onChange(value - 1)}><Icons.minus className="h-3.5 w-3.5" /></Button><output aria-label={label} className="w-6 text-center text-sm tabular-nums">{value}</output><Button variant="outline" size="sm" className="h-7 w-7 p-0" aria-label={`${label} +`} disabled={value >= 10} onClick={() => onChange(value + 1)}><Icons.plus className="h-3.5 w-3.5" /></Button></div>
}
