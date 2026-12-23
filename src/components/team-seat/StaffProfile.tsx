import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TIMEZONES } from '@/components/vendor-settings/forms/basicSetup.helpers';
import { SettingsSection, SettingsSections } from '@/components/vendor-settings/SettingsSection';
import { UnsavedChangesBar } from '@/components/vendor-settings/UnsavedChangesBar';
import { LOCALES, SELECTABLE_LOCALES, isLocale, useApiError, useTranslation } from '@/i18n';
import { useOnboarding } from '@/onboarding/store/onboarding.store';
import { teamMeService } from '@/services/team-me.service';
import { useStoreStore } from '@/store';
import { useTeamContext } from '@/team/team-context';
import type { TeamSeatSettings } from '@/types/team-seat.types';
import { TeamMembershipsSection } from './TeamMembershipsSection';
import { useTeamMemberships } from './use-team-memberships';
import { useSeatLanguage } from '@/team/seat-language';

/** Radix Select has no empty value: this one stands for `null`, "the shop's". */
const SHOP = 'shop';

/**
 * The Profile tab for a team member.
 *
 * The owner's Profile edits the BUSINESS's profile (a staff session's
 * `role_entity` is the business), which is neither theirs to change nor about
 * them. So a team member sees what is true for them instead:
 *
 *   · who is signed in, the shop, and the roles the owner gave them;
 *   · their own settings for this seat — the shop's alerts to their own
 *     channels, the language and time zone of those messages
 *     (`PATCH /me/team-settings`, saved through the floating bar);
 *   · the other teams they belong to, each with Leave.
 */
export function StaffProfile() {
  const { t } = useTranslation();
  const apiError = useApiError();
  const user = useOnboarding().session?.user;
  const { store } = useStoreStore();
  const { context, workspaces } = useTeamContext();
  const { list, failed, reload, drop } = useTeamMemberships(true);
  const setSeatLanguage = useSeatLanguage((s) => s.set);

  const workspaceId = context?.workspaceId ?? null;
  const seat = list?.find((row) => row.workspaceId === workspaceId) ?? null;
  const saved = seat?.personal ?? null;

  const [draft, setDraft] = useState<TeamSeatSettings | null>(null);
  const [savedOverride, setSavedOverride] = useState<TeamSeatSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const current = savedOverride ?? saved;

  // Seed the form once the seat has loaded.
  useEffect(() => {
    if (saved && !draft) setDraft(saved);
  }, [saved, draft]);

  const shopName =
    store?.name ??
    workspaces?.find((row) => row.current)?.businessName ??
    seat?.businessName ??
    '—';
  const roles = context?.roleLabels ?? [];
  const signedInAs = user?.login_email || user?.login_phone || '—';

  const changed: Partial<TeamSeatSettings> = {};
  if (draft && current) {
    if (draft.notificationOptIn !== current.notificationOptIn) changed.notificationOptIn = draft.notificationOptIn;
    if (draft.language !== current.language) changed.language = draft.language;
    if (draft.timezone !== current.timezone) changed.timezone = draft.timezone;
  }
  const dirty = Object.keys(changed).length > 0;

  const save = async () => {
    if (!dirty) return;
    setSaving(true);
    try {
      const next = await teamMeService.updateSettings(changed);
      setSavedOverride(next);
      setDraft(next);
      // The dashboard follows the seat's language too, not only the messages.
      if (workspaceId) setSeatLanguage(workspaceId, next.language);
      toast.success(t('teamSeat.settings.saved'));
    } catch (err) {
      apiError.toast(err, { context: 'teamSeat', fallbackKey: 'teamSeat.settings.saveFailed' });
    } finally {
      setSaving(false);
    }
  };

  // A saved value the menus below do not list still shows as itself.
  const languages: string[] = [...SELECTABLE_LOCALES];
  if (draft?.language && !languages.includes(draft.language)) languages.push(draft.language);
  const unlistedZone =
    draft?.timezone && !TIMEZONES.some((tz) => tz.value === draft.timezone) ? draft.timezone : null;

  return (
    <>
      <SettingsSections>
        <SettingsSection title={t('teamSeat.profile.title')} info={t('teamSeat.profile.info')}>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t('teamSeat.profile.signedInAs')}</dt>
              <dd className="min-w-0 truncate font-medium">{signedInAs}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t('teamSeat.profile.shop')}</dt>
              <dd className="min-w-0 truncate font-medium">{shopName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t('teamSeat.profile.roles')}</dt>
              <dd className="min-w-0 text-right font-medium">
                {roles.length > 0 ? roles.join(', ') : t('teamSeat.profile.noRoles')}
              </dd>
            </div>
          </dl>
        </SettingsSection>

        <SettingsSection title={t('teamSeat.settings.title')} info={t('teamSeat.settings.info')}>
          {failed ? (
            <div className="flex items-center justify-between gap-3 text-sm">
              <p className="text-muted-foreground">{t('teamSeat.settings.loadFailed')}</p>
              <Button variant="outline" size="sm" onClick={reload}>
                {t('teamSeat.settings.retry')}
              </Button>
            </div>
          ) : !draft ? (
            <div className="h-32 animate-pulse rounded-lg bg-muted" />
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <Label htmlFor="seat-notify">{t('teamSeat.settings.notify')}</Label>
                  <p className="text-xs text-muted-foreground">{t('teamSeat.settings.notifyHint')}</p>
                </div>
                <Switch
                  id="seat-notify"
                  checked={draft.notificationOptIn}
                  onCheckedChange={(on) => setDraft({ ...draft, notificationOptIn: on })}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="seat-language">{t('teamSeat.settings.language')}</Label>
                  <Select
                    value={draft.language ?? SHOP}
                    onValueChange={(value) => setDraft({ ...draft, language: value === SHOP ? null : value })}
                  >
                    <SelectTrigger id="seat-language" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SHOP}>{t('teamSeat.settings.sameAsShop')}</SelectItem>
                      {languages.map((code) => (
                        <SelectItem key={code} value={code}>
                          {isLocale(code) ? LOCALES[code].nativeLabel : code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="seat-timezone">{t('teamSeat.settings.timezone')}</Label>
                  <Select
                    value={draft.timezone ?? SHOP}
                    onValueChange={(value) => setDraft({ ...draft, timezone: value === SHOP ? null : value })}
                  >
                    <SelectTrigger id="seat-timezone" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SHOP}>{t('teamSeat.settings.sameAsShop')}</SelectItem>
                      {TIMEZONES.map((tz) => (
                        <SelectItem key={tz.value} value={tz.value}>
                          {t(tz.cityKey)} ({tz.offset})
                        </SelectItem>
                      ))}
                      {unlistedZone && <SelectItem value={unlistedZone}>{unlistedZone}</SelectItem>}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          )}
        </SettingsSection>

        {list && <TeamMembershipsSection memberships={list} currentWorkspaceId={workspaceId} onLeft={drop} />}
      </SettingsSections>

      <UnsavedChangesBar
        visible={dirty || saving}
        saving={saving}
        onDiscard={() => current && setDraft(current)}
        onSave={save}
      />
    </>
  );
}

/**
 * The owner's Profile tab, under their own profile: the teams they also belong
 * to in other shops. Asks the server only when the workspace list says there
 * is at least one, so an owner with no seats makes no request and sees nothing.
 */
export function OwnTeamMemberships() {
  const { workspaces } = useTeamContext();
  const hasSeats = workspaces?.some((row) => row.kind === 'team') ?? false;
  const { list, drop } = useTeamMemberships(hasSeats);
  if (!hasSeats || !list) return null;
  return (
    <SettingsSections>
      <TeamMembershipsSection memberships={list} currentWorkspaceId={null} onLeft={drop} />
    </SettingsSections>
  );
}
