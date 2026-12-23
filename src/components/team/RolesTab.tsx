import { useState } from 'react';
import { toast } from 'sonner';
import { MoreVertical, Pencil, Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ResponsiveModal } from '@/components/services/ResponsiveModal';
import { useApiError, useTranslation } from '@/i18n';
import { teamService } from '@/services/team.service';
import { ApiError } from '@/types/api';
import type { TeamCatalog, TeamCustomRole } from '@/types/team.types';
import type { TeamSetup } from './useTeamSetup';
import { RoleEditorDialog } from './RoleEditorDialog';
import { permissionLabel, presetDescription, presetLabel, type DynamicT } from './team-labels';

/**
 * Presets are Wi-Mall's and read-only; the shop's own roles are made of the
 * permissions the owner picks. A role somebody holds cannot be deleted
 * (`409 TEAM_ROLE_IN_USE`, `details.members`).
 */
export function RolesTab({ setup }: { setup: TeamSetup }) {
  const tr = useTranslation();
  const { t, locale } = tr;
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<TeamCustomRole | null>(null);
  const [deleting, setDeleting] = useState<TeamCustomRole | null>(null);
  const { roles, catalog } = setup;
  const custom = roles?.custom ?? [];

  const openEditor = (role: TeamCustomRole | null) => {
    setEditing(role);
    setEditorOpen(true);
  };

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">{t('team.roles.customTitle')}</h2>
            <p className="text-sm text-muted-foreground">{t('team.roles.customDescription')}</p>
          </div>
          <Button variant="outline" className="shrink-0" onClick={() => openEditor(null)}>
            <Plus className="size-4" />
            {t('team.roles.new')}
          </Button>
        </div>
        {custom.length === 0 ? (
          <div className="rounded-xl border border-dashed px-4 py-6 text-center">
            <p className="font-medium">{t('team.roles.customEmpty')}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t('team.roles.customEmptyBody')}</p>
          </div>
        ) : (
          <ul className="-mx-4 divide-y md:mx-0 md:rounded-xl md:border">
            {custom.map((role) => (
              <li key={role.id} className="flex items-start gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium">{role.name}</p>
                  {role.description && <p className="text-sm text-muted-foreground">{role.description}</p>}
                  <PermissionList keys={role.permissions} catalog={catalog} tr={tr} />
                  <p className="text-xs text-muted-foreground">
                    {t('team.roles.heldBy', { count: role.membersCount })}
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="-mr-2 shrink-0 tap-target"
                      aria-label={t('team.roles.actionsLabel', { name: role.name })}
                    >
                      <MoreVertical className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => openEditor(role)}>
                      <Pencil className="mr-2 size-4" />
                      {t('team.roles.edit')}
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(role)}>
                      <Trash2 className="mr-2 size-4" />
                      {t('team.roles.delete')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-semibold">{t('team.roles.presetsTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('team.roles.presetsDescription')}</p>
        </div>
        <ul className="-mx-4 divide-y md:mx-0 md:rounded-xl md:border">
          {(roles?.presets ?? []).map((preset) => (
            <li key={preset.key} className="space-y-1 px-4 py-3.5">
              <p className="font-medium">{presetLabel(preset, locale)}</p>
              <p className="text-sm text-muted-foreground">{presetDescription(tr, preset)}</p>
              <PermissionList keys={preset.permissions} catalog={catalog} tr={tr} />
            </li>
          ))}
        </ul>
      </section>

      <RoleEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        catalog={catalog}
        role={editing}
        onSaved={() => void setup.refreshRoles()}
      />
      <DeleteRoleDialog role={deleting} onClose={() => setDeleting(null)} onDone={() => void setup.refreshRoles()} />
    </div>
  );
}

/** What a role lets someone do, in words, on one line. */
function PermissionList({ keys, catalog, tr }: { keys: string[]; catalog: TeamCatalog | null; tr: DynamicT }) {
  if (keys.length === 0) return null;
  const labels = keys.map((key) => {
    const known = catalog?.permissions.find((p) => p.key === key);
    return permissionLabel(tr, { key, label: known?.label ?? key });
  });
  return <p className="text-xs text-muted-foreground">{labels.join(' · ')}</p>;
}

/**
 * Names from `details.members` of `TEAM_ROLE_IN_USE`, when it is a list.
 * Today the server sends a COUNT there (`team-management.service.ts`,
 * `deleteRole`), which yields '' and the caller falls back to the role's
 * `membersCount`; names are read in case a later server sends them.
 */
function namesOf(err: unknown): string {
  if (!(err instanceof ApiError)) return '';
  const members = err.detailsObject?.members;
  if (!Array.isArray(members)) return '';
  return members
    .map((m: unknown) => {
      if (typeof m === 'string') return m;
      if (m && typeof m === 'object') {
        const o = m as Record<string, unknown>;
        const name = o.displayName ?? o.name ?? o.address;
        return typeof name === 'string' ? name : '';
      }
      return '';
    })
    .filter(Boolean)
    .join(', ');
}

function DeleteRoleDialog({
  role,
  onClose,
  onDone,
}: {
  role: TeamCustomRole | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const apiError = useApiError();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!role) return null;
  const inUse = role.membersCount > 0;

  const close = () => {
    if (saving) return;
    setError(null);
    onClose();
  };

  const confirm = async () => {
    setSaving(true);
    setError(null);
    try {
      await teamService.deleteRole(role.id);
      toast.success(t('team.roles.deleted', { name: role.name }));
      onDone();
      onClose();
    } catch (err) {
      const names = namesOf(err);
      setError(
        apiError.resolve(err, {
          fallbackKey: 'errors.unknown',
          params: { names: names || t('team.roles.heldBy', { count: role.membersCount }) },
        }),
      );
      onDone();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModal
      open
      onOpenChange={(open) => !open && close()}
      disableClose={saving}
      title={t('team.roles.deleteTitle', { name: role.name })}
      description={inUse ? t('team.roles.inUse') : t('team.roles.deleteBody')}
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={saving}>
            {t('common.actions.cancel')}
          </Button>
          {/* Tried even when the count says someone holds it: the count can be
              stale, and the refusal names who still has the role. */}
          <Button variant="destructive" onClick={confirm} disabled={saving}>
            {saving && <Spinner className="mr-2 size-4" />}
            {t('team.roles.delete')}
          </Button>
        </>
      }
    >
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </ResponsiveModal>
  );
}
