import { useShallow } from 'zustand/react/shallow'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/ui/icons'
import { ProfileForm } from '@/components/welcome/ProfileForm'
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog'
import { useAppStore } from '@/stores/app-store'
import { toast } from '@/hooks/use-toast'
import { CloudflareProfile } from '@/types'
import { formatSafeDate } from '@/lib/file'

interface ProfileManagementDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

type ViewMode = 'list' | 'add' | 'edit'

export function ProfileManagementDialog({
  open,
  onOpenChange,
}: ProfileManagementDialogProps) {
  const { t, i18n } = useTranslation()
  const { profiles, deleteProfile, setCurrentProfile, loadProfiles } = useAppStore(useShallow(state => ({
    profiles: state.profiles,
    deleteProfile: state.deleteProfile,
    setCurrentProfile: state.setCurrentProfile,
    loadProfiles: state.loadProfiles,
  })))
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [editingProfile, setEditingProfile] = useState<CloudflareProfile | null>(null)
  const [deletingProfile, setDeletingProfile] = useState<CloudflareProfile | null>(null)

  const handleAddProfile = () => {
    setEditingProfile(null)
    setViewMode('add')
  }

  const handleEditProfile = (profile: CloudflareProfile) => {
    setEditingProfile(profile)
    setViewMode('edit')
  }

  const handleDeleteProfile = (profile: CloudflareProfile) => {
    setDeletingProfile(profile)
  }

  const handleConfirmDeleteProfile = async () => {
    if (!deletingProfile) return

    try {
      await deleteProfile(deletingProfile.id)
    } catch (error) {
      toast({
        title: t('common.error'),
        description: t('profile.saveFailed', {
          action: t('common.delete').toLowerCase(),
          error: String(error),
        }),
        variant: 'destructive',
      })
      throw error
    }
  }

  const handleProfileSaved = async (profileId: string) => {
    setViewMode('list')
    setEditingProfile(null)
    await loadProfiles()
    const profile = useAppStore.getState().profiles.find(p => p.id === profileId)
    if (profile) {
      setCurrentProfile(profile)
    }
  }

  const handleBack = () => {
    setViewMode('list')
    setEditingProfile(null)
  }

  const handleClose = (isOpen: boolean) => {
    if (!isOpen) {
      setViewMode('list')
      setEditingProfile(null)
    }
    onOpenChange(isOpen)
  }

  const renderList = () => (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Icons.settings className="h-5 w-5" />
          {t('profile.manageProfiles')}
        </DialogTitle>
        <DialogDescription>
          {t('profile.manageProfilesDescription')}
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col min-h-0 flex-1">
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm text-muted-foreground">
            {profiles.length} {profiles.length === 1 ? t('profile.profile') : t('profile.profiles')}
          </span>
          <Button size="sm" onClick={handleAddProfile}>
            <Icons.plus className="h-4 w-4 mr-2" />
            {t('profile.addProfile')}
          </Button>
        </div>

        <div className="flex-1 overflow-auto min-h-0 -mx-6 px-6">
          {profiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Icons.cloud className="h-8 w-8 mb-4 text-muted-foreground" />
              <p className="text-sm font-medium mb-2">{t('profile.noProfiles')}</p>
              <p className="text-xs text-center max-w-xs mb-4">
                {t('profile.noProfilesDescription')}
              </p>
              <Button size="sm" onClick={handleAddProfile}>
                <Icons.plus className="h-4 w-4 mr-2" />
                {t('profile.addProfile')}
              </Button>
            </div>
          ) : (
            <div className="space-y-0">
              {profiles.map((profile) => (
                <div
                  key={profile.id}
                  className="border-b border-border/60 last:border-0"
                >
                  <div className="py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3 flex-1 min-w-0">
                        <div className="flex-shrink-0">
                          <Icons.cloud className="h-4 w-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-medium text-sm truncate">
                            {profile.name}
                          </h3>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <span className="truncate max-w-[120px]" title={profile.account_id}>
                              ID: {profile.account_id.slice(0, 8)}...
                            </span>
                            {profile.last_used && (
                              <span className="flex items-center">
                                <Icons.clock className="h-3 w-3 mr-1" />
                                {formatSafeDate(profile.last_used, { locale: i18n.resolvedLanguage })}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0"
                          title={t('common.edit')}
                          aria-label={`${t('common.edit')} ${profile.name}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            handleEditProfile(profile)
                          }}
                        >
                          <Icons.edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                          title={t('common.delete')}
                          aria-label={`${t('common.delete')} ${profile.name}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDeleteProfile(profile)
                          }}
                        >
                          <Icons.delete className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  )

  const renderForm = () => (
    <>
      <DialogHeader>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 -ml-2"
            aria-label={t('welcome.backToMain')}
            onClick={handleBack}
          >
            <Icons.back className="h-4 w-4" />
          </Button>
          <div>
            <DialogTitle>
              {editingProfile ? t('profile.editProfile') : t('profile.addProfile')}
            </DialogTitle>
            <DialogDescription>
              {t('profile.configureCredentials')}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="flex-1 overflow-auto min-h-0 -mx-6 px-6">
        <ProfileForm
          onProfileSaved={handleProfileSaved}
          editingProfile={editingProfile}
        />
      </div>
    </>
  )

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-hidden flex flex-col">
          {viewMode === 'list' ? renderList() : renderForm()}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deletingProfile !== null}
        onOpenChange={(isOpen) => { if (!isOpen) setDeletingProfile(null) }}
        title={t('profile.deleteProfileTitle')}
        description={deletingProfile ? t('profile.deleteConfirm', { name: deletingProfile.name }) : ''}
        confirmLabel={t('common.delete')}
        onConfirm={handleConfirmDeleteProfile}
      />
    </>
  )
}
