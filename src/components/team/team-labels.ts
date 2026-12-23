// Labels and small rules for the team screen.
//
// The server sends English labels for permissions and a `?lang=` label for the
// preset roles; this app has its own words for the vendor catalog
// (`team.permissions.*`, `team.topics.*`, `team.presets.*`) and falls back to
// the server's for anything added later.

import type { TranslateParams } from '@/i18n';
import { ApiError } from '@/types/api';
import type {
  TeamCatalog,
  TeamCustomRole,
  TeamMember,
  TeamPermission,
  TeamPreset,
  TeamRoleAssignment,
  TeamRoles,
  TeamTopic,
} from '@/types/team.types';

/** What the lookups need from `useTranslation()`. */
export interface DynamicT {
  tDynamic: (key: string, params?: TranslateParams) => string;
  hasKey: (key: string) => boolean;
}

function lookup(tr: DynamicT, key: string, fallback: string, params?: TranslateParams): string {
  return tr.hasKey(key) ? tr.tDynamic(key, params) : fallback;
}

type Lang = 'en' | 'fr' | 'pt' | 'es' | 'ar';

export function presetLabel(preset: TeamPreset, locale: string): string {
  return preset.labels[locale as Lang] ?? preset.labels.en ?? preset.key;
}

export function presetDescription(tr: DynamicT, preset: TeamPreset): string {
  return lookup(tr, `team.presets.${preset.key}.description`, preset.description ?? '');
}

export function permissionLabel(tr: DynamicT, permission: Pick<TeamPermission, 'key' | 'label'>): string {
  return lookup(tr, `team.permissions.${permission.key}.label`, permission.label || permission.key);
}

export function permissionDescription(
  tr: DynamicT,
  permission: Pick<TeamPermission, 'key' | 'description'>,
): string {
  return lookup(tr, `team.permissions.${permission.key}.description`, permission.description ?? '');
}

export function topicLabel(tr: DynamicT, topic: Pick<TeamTopic, 'key'>): string {
  return lookup(tr, `team.topics.${topic.key}`, topic.key);
}

/** One activity event in words: "invited Ada", "Ada joined the team". */
export function eventLabel(tr: DynamicT, type: string, name: string): string {
  return lookup(tr, `team.activity.events.${type}`, tr.tDynamic('team.activity.events.other'), { name });
}

/** Stable identity of a role assignment, for checkbox state. */
export function roleKey(role: TeamRoleAssignment): string {
  return role.kind === 'preset' ? `preset:${role.key}` : `custom:${role.roleId}`;
}

export function roleFromKey(key: string): TeamRoleAssignment {
  const at = key.indexOf(':');
  const kind = key.slice(0, at);
  const id = key.slice(at + 1);
  return kind === 'preset' ? { kind: 'preset', key: id } : { kind: 'custom', roleId: id };
}

/** Every permission the chosen roles grant together. */
export function permissionsOf(roleKeys: readonly string[], roles: TeamRoles | null): Set<string> {
  const out = new Set<string>();
  if (!roles) return out;
  for (const key of roleKeys) {
    const role = roleFromKey(key);
    const found: TeamPreset | TeamCustomRole | undefined =
      role.kind === 'preset'
        ? roles.presets.find((p) => p.key === role.key)
        : roles.custom.find((c) => c.id === role.roleId);
    for (const p of found?.permissions ?? []) out.add(p);
  }
  return out;
}

/** The alert topics a set of permissions already brings. */
export function coveredTopics(permissions: Set<string>, catalog: TeamCatalog | null): Set<string> {
  const out = new Set<string>();
  for (const topic of catalog?.topics ?? []) {
    if (permissions.has(topic.permission)) out.add(topic.key);
  }
  return out;
}

/** The person as the list shows them: their name, else the address invited. */
export function memberName(member: TeamMember): string {
  return member.displayName?.trim() || member.invite?.address || '—';
}

export function initials(name: string): string {
  const parts = name
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/**
 * The status to show. An invitation past its date is its own state for the
 * owner ("expired — resend or cancel") although the server still says
 * `invited`: `invitationLive: false`.
 */
export type MemberDisplayStatus = TeamMember['status'] | 'expired';

export function displayStatus(member: TeamMember): MemberDisplayStatus {
  if (member.status === 'invited' && member.invitationLive === false) return 'expired';
  return member.status;
}

/** `money.read` — what the Accountant hint suggests adding (O-1). */
export const MONEY_READ = 'money.read';

/** 1–5 roles per member. */
export const MAX_ROLES = 5;

/** An invitation can be sent again at most this many times. */
export const MAX_RESENDS = 5;

/** The server's error code, when the error came from the server. */
export function errorCode(err: unknown): string | null {
  return err instanceof ApiError ? err.code : null;
}
