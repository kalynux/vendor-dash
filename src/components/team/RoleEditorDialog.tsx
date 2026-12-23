import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { ResponsiveModal } from '@/components/services/ResponsiveModal';
import { useApiError, useTranslation } from '@/i18n';
import { teamService } from '@/services/team.service';
import type { TeamCatalog, TeamCustomRole } from '@/types/team.types';
import { permissionDescription, permissionLabel } from './team-labels';

interface RoleDraft {
  name: string;
  description: string;
  permissions: string[];
}

interface RoleEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalog: TeamCatalog | null;
  /** Editing this role; absent = a new one. */
  role?: TeamCustomRole | null;
  /** A new role's starting point (the Accountant hint pre-ticks `money.read`). */
  initial?: Partial<RoleDraft>;
  onSaved: (role: TeamCustomRole) => void;
}

const NAME_MAX = 60;
const DESCRIPTION_MAX = 300;

/**
 * Create or edit one of the shop's own roles. The list is the server's
 * grantable catalog (`GET /vendor/team/permissions`): owner-only keys are never
 * in it, and the money ones are marked because no preset has them.
 */
export function RoleEditorDialog(props: RoleEditorDialogProps) {
  // Re-keyed per opening so a draft never leaks from one role into the next.
  if (!props.open) return null;
  return <RoleEditorForm key={props.role?.id ?? 'new'} {...props} />;
}

function RoleEditorForm({ open, onOpenChange, catalog, role, initial, onSaved }: RoleEditorDialogProps) {
  const tr = useTranslation();
  const { t } = tr;
  const apiError = useApiError();
  const [name, setName] = useState(role?.name ?? initial?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? initial?.description ?? '');
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(role?.permissions ?? initial?.permissions ?? []),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  const toggle = (key: string, on: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const nameMissing = name.trim().length === 0;
  const nonePicked = selected.size === 0;

  const save = async () => {
    setTried(true);
    if (nameMissing || nonePicked || saving) return;
    setSaving(true);
    setError(null);
    const input = {
      name: name.trim(),
      description: description.trim() || null,
      permissions: [...selected],
    };
    try {
      const saved = role ? await teamService.updateRole(role.id, input) : await teamService.createRole(input);
      toast.success(role ? t('team.roles.editor.updated') : t('team.roles.editor.created'));
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError(apiError.resolve(err, { fallbackKey: 'errors.unknown' }));
    } finally {
      setSaving(false);
    }
  };

  const permissions = catalog?.permissions ?? [];

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      disableClose={saving}
      title={role ? t('team.roles.editor.editTitle') : t('team.roles.editor.newTitle')}
      description={t('team.roles.editor.description')}
      desktopClassName="sm:max-w-xl"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Spinner className="mr-2 size-4" />}
            {t('team.roles.editor.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="team-role-name">{t('team.roles.editor.name')}</Label>
          <Input
            id="team-role-name"
            value={name}
            maxLength={NAME_MAX}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('team.roles.editor.namePlaceholder')}
            aria-invalid={tried && nameMissing}
            className="h-11 md:h-9"
          />
          {tried && nameMissing && <p className="text-xs text-destructive">{t('team.roles.editor.nameRequired')}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="team-role-description">{t('team.roles.editor.descriptionLabel')}</Label>
          <Textarea
            id="team-role-description"
            value={description}
            maxLength={DESCRIPTION_MAX}
            rows={2}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t('team.roles.editor.permissions')}</legend>
          <p className="text-xs text-muted-foreground">{t('team.roles.editor.permissionsHint')}</p>
          <ul className="divide-y rounded-xl border">
            {permissions.map((permission) => {
              const id = `team-perm-${permission.key}`;
              return (
                <li key={permission.key}>
                  <label htmlFor={id} className="flex cursor-pointer items-start gap-3 p-3">
                    <Checkbox
                      id={id}
                      checked={selected.has(permission.key)}
                      onCheckedChange={(v) => toggle(permission.key, v === true)}
                      className="mt-0.5"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        {permissionLabel(tr, permission)}
                        {permission.financial && (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                            {t('team.access.money')}
                          </span>
                        )}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {permissionDescription(tr, permission)}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {tried && nonePicked && (
            <p className="text-xs text-destructive">{t('team.roles.editor.permissionsRequired')}</p>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </ResponsiveModal>
  );
}
