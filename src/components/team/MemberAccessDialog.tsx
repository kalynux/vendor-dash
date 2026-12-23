import { useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Info, Wallet } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ChoiceChips } from '@/components/ui/choice-chips';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { ResponsiveModal } from '@/components/services/ResponsiveModal';
import { useApiError, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { teamService } from '@/services/team.service';
import type { TeamCustomRole, TeamLocation, TeamMember, TeamScope } from '@/types/team.types';
import type { TeamSetup } from './useTeamSetup';
import { RoleEditorDialog } from './RoleEditorDialog';
import {
  MAX_ROLES,
  MONEY_READ,
  coveredTopics,
  permissionsOf,
  presetDescription,
  presetLabel,
  roleFromKey,
  roleKey,
  topicLabel,
} from './team-labels';

const ACCOUNTANT = 'accountant';
const UNLOCATED = 'unlocated';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface MemberAccessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  setup: TeamSetup;
  /** Editing this member's access; absent = a new invitation. */
  member?: TeamMember | null;
  onDone: () => void;
}

/** Invite someone, or change what a member can do and where. */
export function MemberAccessDialog(props: MemberAccessDialogProps) {
  if (!props.open) return null;
  return <MemberAccessForm key={props.member?.id ?? 'invite'} {...props} />;
}

/** A location's identity in the picker: two kinds can share an id. */
const locationKey = (location: Pick<TeamLocation, 'kind' | 'id'>) =>
  location.kind === UNLOCATED ? UNLOCATED : `${location.kind}:${location.id}`;

function initialLocations(member: TeamMember | null | undefined): Set<string> {
  const out = new Set<string>();
  for (const location of member?.scope.locations ?? []) out.add(locationKey(location));
  if (member?.scope.includeUnlocated) out.add(UNLOCATED);
  return out;
}

function MemberAccessForm({ open, onOpenChange, setup, member, onDone }: MemberAccessDialogProps) {
  const tr = useTranslation();
  const { t, locale } = tr;
  const apiError = useApiError();
  const { roles, catalog, locations } = setup;
  const editing = !!member;

  const [address, setAddress] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<string[]>(() => (member?.roles ?? []).map(roleKey));
  const [allLocations, setAllLocations] = useState<boolean>(member ? member.scope.all : true);
  const [picked, setPicked] = useState<Set<string>>(() => initialLocations(member));
  const [extraTopics, setExtraTopics] = useState<Set<string>>(() => new Set(member?.extraTopics ?? []));
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moneyRoleOpen, setMoneyRoleOpen] = useState(false);

  const granted = useMemo(() => permissionsOf(selectedRoles, roles), [selectedRoles, roles]);
  const covered = useMemo(() => coveredTopics(granted, catalog), [granted, catalog]);
  const optionalTopics = (catalog?.topics ?? []).filter((topic) => !covered.has(topic.key));

  // O-1: Accountant sees no money. Suggest `money.read` by name — through this
  // API, a role of the shop's own that holds it.
  const showAccountantHint = selectedRoles.includes(`preset:${ACCOUNTANT}`) && !granted.has(MONEY_READ);
  const existingMoneyRole = roles?.custom.find(
    (r) => r.permissions.includes(MONEY_READ) && !selectedRoles.includes(`custom:${r.id}`),
  );

  const toggleRole = (key: string, on: boolean) => {
    setSelectedRoles((prev) => {
      if (on) return prev.includes(key) || prev.length >= MAX_ROLES ? prev : [...prev, key];
      return prev.filter((k) => k !== key);
    });
  };

  const toggleIn = (setter: typeof setPicked, key: string, on: boolean) => {
    setter((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const scope: TeamScope = allLocations
    ? { all: true }
    : {
        all: false,
        locations: locations
          .filter((l) => l.kind !== UNLOCATED && picked.has(locationKey(l)))
          .map((l) =>
            l.kind === 'agency_depot'
              ? { kind: 'agency_depot' as const, id: l.id, agencyId: l.agency_id }
              : { kind: 'vendor_address' as const, id: l.id },
          ),
        includeUnlocated: picked.has(UNLOCATED),
      };

  const emailValid = editing || EMAIL_PATTERN.test(address.trim());
  const rolesValid = selectedRoles.length > 0;
  const scopeValid = allLocations || picked.size > 0;

  // A topic a role already brings is dropped from the extras: it arrives anyway.
  const extras = [...extraTopics].filter((key) => !covered.has(key));

  const submit = async () => {
    setTried(true);
    if (!emailValid || !rolesValid || !scopeValid || saving) return;
    setSaving(true);
    setError(null);
    const roleList = selectedRoles.map(roleFromKey);
    try {
      if (member) {
        await teamService.updateMember(member.id, { roles: roleList, scope, extraTopics: extras });
        toast.success(t('team.access.updated'));
      } else {
        // Email only: WhatsApp invitations wait on Meta's template approval.
        const result = await teamService.invite({
          channel: 'email',
          address: address.trim(),
          roles: roleList,
          scope,
          extraTopics: extras,
        });
        // The invitation exists either way; only the email could not leave.
        if (result.delivery === 'failed') toast.warning(t('team.access.deliveryFailed'));
        else toast.success(t('team.access.invited'));
      }
      onDone();
      onOpenChange(false);
    } catch (err) {
      setError(apiError.resolve(err, { fallbackKey: 'errors.unknown' }));
    } finally {
      setSaving(false);
    }
  };

  const onMoneyRoleSaved = (role: TeamCustomRole) => {
    void setup.refreshRoles();
    toggleRole(`custom:${role.id}`, true);
  };

  const presets = roles?.presets ?? [];
  const custom = roles?.custom ?? [];

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      disableClose={saving}
      title={editing ? t('team.access.editTitle') : t('team.access.inviteTitle')}
      description={editing ? t('team.access.editDescription') : t('team.access.inviteDescription')}
      desktopClassName="sm:max-w-2xl"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Spinner className="mr-2 size-4" />}
            {editing ? t('team.access.save') : t('team.access.send')}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {!editing && (
          <section className="space-y-1.5">
            <Label htmlFor="team-invite-address">{t('team.access.emailLabel')}</Label>
            <Input
              id="team-invite-address"
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={t('team.access.emailPlaceholder')}
              aria-invalid={tried && !emailValid}
              className="h-11 md:h-9"
            />
            {tried && !emailValid ? (
              <p className="text-xs text-destructive">{t('team.access.emailInvalid')}</p>
            ) : (
              <p className="text-xs text-muted-foreground">{t('team.access.addressHint')}</p>
            )}
          </section>
        )}

        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <Label>{t('team.access.roles')}</Label>
            <span className="text-xs text-muted-foreground">
              {t('team.access.rolesCount', { count: selectedRoles.length, max: MAX_ROLES })}
            </span>
          </div>
          <ul className="divide-y rounded-xl border">
            {presets.map((preset) => {
              const key = `preset:${preset.key}`;
              const checked = selectedRoles.includes(key);
              return (
                <CheckRow
                  key={key}
                  id={`team-role-${preset.key}`}
                  checked={checked}
                  disabled={!checked && selectedRoles.length >= MAX_ROLES}
                  onChange={(on) => toggleRole(key, on)}
                  title={presetLabel(preset, locale)}
                  description={presetDescription(tr, preset)}
                />
              );
            })}
          </ul>
          {custom.length > 0 && (
            <>
              <p className="pt-2 text-xs font-medium text-muted-foreground">{t('team.roles.customTitle')}</p>
              <ul className="divide-y rounded-xl border">
                {custom.map((role) => {
                  const key = `custom:${role.id}`;
                  const checked = selectedRoles.includes(key);
                  return (
                    <CheckRow
                      key={key}
                      id={`team-role-${role.id}`}
                      checked={checked}
                      disabled={!checked && selectedRoles.length >= MAX_ROLES}
                      onChange={(on) => toggleRole(key, on)}
                      title={role.name}
                      description={role.description ?? undefined}
                    />
                  );
                })}
              </ul>
            </>
          )}
          {tried && !rolesValid && <p className="text-xs text-destructive">{t('team.access.rolesRequired')}</p>}

          {showAccountantHint && (
            <div className="flex gap-3 rounded-xl bg-amber-500/10 p-3 text-sm">
              <Wallet className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <div className="space-y-2">
                <p>{t('team.access.accountantHint')}</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    existingMoneyRole ? toggleRole(`custom:${existingMoneyRole.id}`, true) : setMoneyRoleOpen(true)
                  }
                  disabled={selectedRoles.length >= MAX_ROLES}
                >
                  {existingMoneyRole
                    ? t('team.access.accountantAddRole', { name: existingMoneyRole.name })
                    : t('team.access.accountantCreateRole')}
                </Button>
              </div>
            </div>
          )}
        </section>

        <section className="space-y-2">
          <Label>{t('team.access.locations')}</Label>
          <p className="text-xs text-muted-foreground">{t('team.access.locationsHint')}</p>
          <ChoiceChips
            label={t('team.access.locations')}
            value={allLocations ? 'all' : 'some'}
            onChange={(next) => setAllLocations(next === 'all')}
            options={[
              { value: 'all', label: t('team.access.allLocations') },
              { value: 'some', label: t('team.access.someLocations') },
            ]}
          />
          {allLocations ? (
            <p className="text-xs text-muted-foreground">{t('team.access.allLocationsHint')}</p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {locations.map((location) => {
                const key = locationKey(location);
                const unlocated = location.kind === UNLOCATED;
                const place = [location.city, location.region].filter(Boolean).join(', ');
                return (
                  <CheckRow
                    key={key}
                    id={`team-location-${key.replace(/[^a-zA-Z0-9_-]/g, '-')}`}
                    checked={picked.has(key)}
                    onChange={(on) => toggleIn(setPicked, key, on)}
                    title={
                      unlocated
                        ? t('team.members.onlineOnly')
                        : location.label || t('team.access.unnamedLocation')
                    }
                    description={
                      unlocated
                        ? t('team.access.unlocatedHint')
                        : location.kind === 'agency_depot'
                          ? [t('team.access.depot'), place].filter(Boolean).join(' · ')
                          : place || undefined
                    }
                  />
                );
              })}
            </ul>
          )}
          {tried && !scopeValid && (
            <p className="text-xs text-destructive">{t('team.access.locationsRequired')}</p>
          )}
        </section>

        {optionalTopics.length > 0 && selectedRoles.length > 0 && (
          <section className="space-y-2">
            <Label>{t('team.access.extraTopics')}</Label>
            <p className="text-xs text-muted-foreground">{t('team.access.extraTopicsHint')}</p>
            <ul className="grid gap-x-4 sm:grid-cols-2">
              {optionalTopics.map((topic) => {
                const id = `team-topic-${topic.key}`;
                return (
                  <li key={topic.key}>
                    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm md:min-h-9">
                      <Checkbox
                        id={id}
                        checked={extraTopics.has(topic.key)}
                        onCheckedChange={(v) => toggleIn(setExtraTopics, topic.key, v === true)}
                      />
                      <span>
                        {topicLabel(tr, topic)}
                        {topic.financial && <MoneyTag>{t('team.access.money')}</MoneyTag>}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {!editing && (
          <p className="flex gap-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {t('team.access.linkNote')}
          </p>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      <RoleEditorDialog
        open={moneyRoleOpen}
        onOpenChange={setMoneyRoleOpen}
        catalog={catalog}
        initial={{
          name: t('team.access.moneyRoleName'),
          description: t('team.access.moneyRoleDescription'),
          permissions: [MONEY_READ],
        }}
        onSaved={onMoneyRoleSaved}
      />
    </ResponsiveModal>
  );
}

function MoneyTag({ children }: { children: ReactNode }) {
  return (
    <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
      {children}
    </span>
  );
}

function CheckRow({
  id,
  checked,
  disabled,
  onChange,
  title,
  description,
}: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  title: string;
  description?: string;
}) {
  return (
    <li>
      <label
        htmlFor={id}
        className={cn('flex items-start gap-3 p-3', disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer')}
      >
        <Checkbox
          id={id}
          checked={checked}
          disabled={disabled}
          onCheckedChange={(v) => onChange(v === true)}
          className="mt-0.5"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{title}</span>
          {description && <span className="block text-xs text-muted-foreground">{description}</span>}
        </span>
      </label>
    </li>
  );
}
