import type { TranslationKey } from '@/i18n';
import type { Workspace, WorkspaceUnavailableReason } from '@/types/workspace.types';

/**
 * Why a workspace cannot be opened, in words. Shown on the disabled row in the
 * picker and in the header switcher alike.
 *
 * The server already decides which reason wins when two apply (a seat's own
 * suspension beats the owner's, O-26), so this only translates what it sent.
 */
export const UNAVAILABLE_LABEL_KEYS: Record<WorkspaceUnavailableReason, TranslationKey> = {
  suspended: 'auth.workspaces.unavailable.suspended',
  business_suspended: 'auth.workspaces.unavailable.businessSuspended',
  business_unavailable: 'auth.workspaces.unavailable.businessUnavailable',
};

/** The second line of a row: why it is closed, else the roles held, else "Your shop". */
export function workspaceSubtitle(
  workspace: Workspace,
  t: (key: TranslationKey) => string,
): string {
  if (!workspace.available) {
    return t(UNAVAILABLE_LABEL_KEYS[workspace.reason ?? 'suspended'] ?? UNAVAILABLE_LABEL_KEYS.suspended);
  }
  if (workspace.kind === 'own') return t('auth.workspaces.ownShop');
  const roles = workspace.roleLabels?.filter(Boolean) ?? [];
  return roles.length > 0 ? roles.join(', ') : t('auth.workspaces.teamMember');
}

/** The row's name. A provider has no Store, so the server sends the account's name. */
export function workspaceName(workspace: Workspace, t: (key: TranslationKey) => string): string {
  return workspace.businessName?.trim() || t('auth.workspaces.unnamed');
}

export function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}
