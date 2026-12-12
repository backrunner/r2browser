import { useTranslation } from 'react-i18next'
import { CloudflareProfile } from '@/types'
import { Icons } from '@/components/ui/icons'
import * as Select from '@radix-ui/react-select'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

interface ProfileSelectorProps {
  profiles: CloudflareProfile[]
  currentProfile: CloudflareProfile | null
  onProfileChange: (profile: CloudflareProfile) => void
  onManageProfiles: () => void
}

export function ProfileSelector({
  profiles,
  currentProfile,
  onProfileChange,
  onManageProfiles,
}: ProfileSelectorProps) {
  const { t } = useTranslation()

  if (profiles.length === 0) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-muted/50 text-sm text-muted-foreground select-none">
        <Icons.info className="h-4 w-4" />
        <span>{t('profile.noProfiles')}</span>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <Select.Root
        value={currentProfile?.id || ''}
        onValueChange={(value) => {
          const profile = profiles.find(p => p.id === value)
          if (profile) onProfileChange(profile)
        }}
      >
        <Select.Trigger
          aria-label={t('profile.selectProfile')}
          className={cn(
            'flex items-center justify-between gap-2 px-2 py-1 rounded-md border border-border bg-background hover:bg-accent transition-colors',
            'text-sm font-medium select-none outline-none focus:ring-2 focus:ring-ring',
            'h-8 w-40 min-w-0 overflow-hidden'
          )}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0 overflow-hidden">
            <Icons.cloud className="h-4 w-4 flex-shrink-0" />
            <span className="min-w-0 flex-1 truncate text-left">
              <Select.Value placeholder={t('profile.selectProfile')}>
                {currentProfile ? (
                  <span className="block truncate">{currentProfile.name}</span>
                ) : (
                  <span className="block truncate text-muted-foreground">{t('profile.selectProfile')}</span>
                )}
              </Select.Value>
            </span>
          </div>
          <Select.Icon className="flex-shrink-0">
            <Icons.chevronRight className="h-4 w-4 rotate-90" />
          </Select.Icon>
        </Select.Trigger>

        <Select.Portal>
          <Select.Content
            className={cn(
              'z-50 overflow-hidden rounded-md border border-border bg-popover shadow-lg',
              'animate-in fade-in-80'
            )}
            position="popper"
            sideOffset={5}
          >
            <Select.Viewport className="p-1">
              {profiles.map((profile) => (
                <Select.Item
                  key={profile.id}
                  value={profile.id}
                  className={cn(
                    'relative flex items-center gap-2 px-3 py-2 rounded-sm text-sm outline-none cursor-pointer select-none',
                    'hover:bg-accent focus:bg-accent transition-colors',
                    'data-[state=checked]:bg-accent/50'
                  )}
                >
                  <Select.ItemText>
                    <div className="flex items-center gap-2">
                      <Icons.cloud className="h-4 w-4" />
                      <span>{profile.name}</span>
                    </div>
                  </Select.ItemText>
                  <Select.ItemIndicator className="ml-auto">
                    <Icons.check className="h-4 w-4" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}

            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={onManageProfiles} title={t('profile.manageProfiles')} aria-label={t('profile.manageProfiles')}>
        <Icons.settings className="h-4 w-4" />
      </Button>
    </div>
  )
}
