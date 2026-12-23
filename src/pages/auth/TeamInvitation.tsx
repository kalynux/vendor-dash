import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, MailX, UsersRound } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LegalLink } from '@/components/common/LegalLink';
import { ResponsiveModal } from '@/components/services/ResponsiveModal';
import { errorCode } from '@/components/team/team-labels';
import { Trans, useApiError, useFormatters, useTranslation, type TranslationKey } from '@/i18n';
import { TEAM_INVITATION_PATH } from '@/lib/signed-out-notice';
import { authService } from '@/services/auth.service';
import { fileRefUrl } from '@/services/files.service';
import { teamInvitationService } from '@/services/team.service';
import type { TeamInvitationPreview } from '@/types/team.types';
import type { WorkspaceOutcome } from '@/types/workspace.types';
import { AuthLayout } from './AuthLayout';
import { useOpenHandoff } from './useWorkspaceOutcome';

type Stage =
  | { kind: 'loading' }
  | { kind: 'invalid' }
  | { kind: 'loadFailed' }
  | { kind: 'ready'; preview: TeamInvitationPreview }
  | { kind: 'declined' }
  | { kind: 'joined' };

/** The server's password rule (8+, upper, lower, digit, symbol) — checked here first. */
const PASSWORD_RULES: { key: TranslationKey; test: (p: string) => boolean }[] = [
  { key: 'account.security.rules.length', test: (p) => p.length >= 8 },
  { key: 'account.security.rules.uppercase', test: (p) => /[A-Z]/.test(p) },
  { key: 'account.security.rules.lowercase', test: (p) => /[a-z]/.test(p) },
  { key: 'account.security.rules.number', test: (p) => /\d/.test(p) },
  { key: 'account.security.rules.special', test: (p) => /[^A-Za-z0-9]/.test(p) },
];

/**
 * `/team-invitation?token=…` — where a team invitation's email lands
 * (api-doc/auth/workspaces.md § Invitations).
 *
 * The token is the credential, like a password-reset link: it is read once,
 * kept in memory only — never in storage, never logged — and the address bar is
 * replaced straight away. Then:
 *
 * - **an account exists** → Accept tries this device's session; with none, or
 *   one of another account, the page signs in right here (on the web too: no
 *   trip to the main site, so the token never leaves this page) and accepts;
 * - **no account** → name, password and the Terms box create one, and the
 *   ticket that answers is redeemed like a "choose a workspace" sign-in;
 * - either way the person lands in the shop they just joined.
 *
 * Unknown, expired, cancelled, declined and used links all answer `404
 * TEAM_INVITE_NOT_FOUND` — "this invitation is no longer valid".
 */
export function TeamInvitation() {
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(window.location.search).get('token') ?? '');
  const [stage, setStage] = useState<Stage>(() => (token ? { kind: 'loading' } : { kind: 'invalid' }));
  const started = useRef(false);

  const load = () =>
    teamInvitationService.preview(token, locale).then(
      (preview) => setStage({ kind: 'ready', preview }),
      (err: unknown) =>
        setStage(errorCode(err) === 'TEAM_INVITE_NOT_FOUND' ? { kind: 'invalid' } : { kind: 'loadFailed' }),
    );

  useEffect(() => {
    // Strict mode runs effects twice in development; read and hide once.
    if (started.current) return;
    started.current = true;
    navigate(TEAM_INVITATION_PATH, { replace: true });
    if (token) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (stage.kind === 'loading') {
    return (
      <AuthLayout title={t('team.invitation.title')}>
        <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
        </p>
      </AuthLayout>
    );
  }
  if (stage.kind === 'invalid') {
    return (
      <AuthLayout title={t('team.invitation.invalidTitle')}>
        <Notice icon={<MailX className="size-10" />} body={t('team.invitation.invalidBody')} />
      </AuthLayout>
    );
  }
  if (stage.kind === 'loadFailed') {
    return (
      <AuthLayout title={t('team.invitation.title')}>
        <div className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground">{t('team.invitation.loadFailed')}</p>
          <Button variant="outline" className="h-11 w-full" onClick={() => void load()}>
            {t('team.invitation.retry')}
          </Button>
        </div>
      </AuthLayout>
    );
  }
  if (stage.kind === 'declined') {
    return (
      <AuthLayout title={t('team.invitation.declinedTitle')}>
        <Notice icon={<UsersRound className="size-10" />} body={t('team.invitation.declinedBody')} />
      </AuthLayout>
    );
  }
  if (stage.kind === 'joined') {
    return (
      <AuthLayout title={t('team.invitation.title')}>
        <p className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {t('team.invitation.joined')}
        </p>
      </AuthLayout>
    );
  }

  return (
    <InvitationCard
      token={token}
      preview={stage.preview}
      onInvalid={() => setStage({ kind: 'invalid' })}
      onDeclined={() => setStage({ kind: 'declined' })}
      onJoined={() => setStage({ kind: 'joined' })}
    />
  );
}

function Notice({ icon, body }: { icon: ReactNode; body: string }) {
  return (
    <div className="space-y-3 py-2 text-center">
      <div className="mx-auto flex w-fit text-muted-foreground">{icon}</div>
      <p className="text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

function InvitationCard({
  token,
  preview,
  onInvalid,
  onDeclined,
  onJoined,
}: {
  token: string;
  preview: TeamInvitationPreview;
  onInvalid: () => void;
  onDeclined: () => void;
  onJoined: () => void;
}) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const apiError = useApiError();
  const openHandoff = useOpenHandoff();
  const address = preview.maskedAddress;

  // The sign-in form shows once Accept found no usable session.
  const [signIn, setSignIn] = useState(false);
  const [wrongAccount, setWrongAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declining, setDeclining] = useState(false);
  // An address already registered: the create form is the wrong one.
  const [mustSignIn, setMustSignIn] = useState(false);
  const registering = !preview.accountExists && !mustSignIn;

  /** Into the workspace that answered: a full load, like a workspace switch. */
  const enter = (outcome: WorkspaceOutcome) => {
    if (outcome.kind === 'session') {
      onJoined();
      window.location.assign('/dashboard');
    } else if (outcome.kind === 'handoff') {
      openHandoff(outcome.handoff);
    } else {
      // A ticket for a list — never the answer here; the picker reads a session.
      setError(t('team.invitation.openedElsewhere'));
    }
  };

  const fail = (err: unknown) => {
    const code = errorCode(err);
    if (code === 'TEAM_INVITE_NOT_FOUND') {
      onInvalid();
      return;
    }
    if (code === 'AUTH_EMAIL_TAKEN' || code === 'AUTH_PHONE_TAKEN') setMustSignIn(true);
    setError(apiError.resolve(err, { fallbackKey: 'team.invitation.failed', context: 'teamInvitation' }));
  };

  /** Accept with whatever session this device holds now, then move into the shop. */
  const acceptAndEnter = async (): Promise<'needs-sign-in' | 'done'> => {
    try {
      const accepted = await teamInvitationService.accept(token);
      enter(await authService.switchWorkspace(accepted.workspaceId));
      return 'done';
    } catch (err) {
      const code = errorCode(err);
      if (code === 'TEAM_INVITE_ADDRESS_MISMATCH') {
        // Signed in as somebody else: drop that session here, ask for the right one.
        await authService.logout();
        setWrongAccount(true);
        setSignIn(true);
        return 'needs-sign-in';
      }
      if (err && typeof err === 'object' && (err as { status?: number }).status === 401) {
        setSignIn(true);
        return 'needs-sign-in';
      }
      throw err;
    }
  };

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      await acceptAndEnter();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const signInAndAccept = async (identifier: string, password: string) => {
    setBusy(true);
    setError(null);
    try {
      await authService.signInToAccept(identifier, password);
      setWrongAccount(false);
      const result = await acceptAndEnter();
      // Still the wrong account after signing in: the address typed is not the invited one.
      if (result === 'needs-sign-in') setError(t('team.invitation.wrongAccount', { address }));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const register = async (displayName: string, password: string) => {
    setBusy(true);
    setError(null);
    try {
      const ticket = await teamInvitationService.register(token, {
        displayName,
        password,
        terms_accepted: true,
      });
      enter(await authService.chooseWorkspace(ticket.ticket, ticket.workspaceId));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const decline = async () => {
    setDeclining(true);
    try {
      await teamInvitationService.decline(token);
      setDeclineOpen(false);
      onDeclined();
    } catch (err) {
      setDeclineOpen(false);
      fail(err);
    } finally {
      setDeclining(false);
    }
  };

  const logo = fileRefUrl(preview.logo as Parameters<typeof fileRefUrl>[0]);

  return (
    <AuthLayout title={t('team.invitation.joinTitle', { business: preview.businessName })}>
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          {logo ? (
            <img src={logo} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
          ) : (
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <UsersRound className="size-5" />
            </div>
          )}
          <div className="min-w-0 space-y-1 text-sm">
            <p>
              {preview.inviterName
                ? t('team.invitation.invitedBy', { name: preview.inviterName })
                : t('team.invitation.invitedGeneric')}
            </p>
            {preview.roleLabels.length > 0 && (
              <p className="text-muted-foreground">
                {t('team.invitation.asRoles', { roles: preview.roleLabels.join(', ') })}
              </p>
            )}
            <p className="text-muted-foreground">
              {t('team.invitation.validUntil', { date: fmt.date(preview.expiresAt) })}
            </p>
          </div>
        </div>

        {registering ? (
          <RegisterForm address={address} busy={busy} onSubmit={register} />
        ) : signIn || mustSignIn ? (
          <SignInForm
            address={address}
            wrongAccount={wrongAccount}
            busy={busy}
            onSubmit={signInAndAccept}
          />
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{t('team.invitation.signInWith', { address })}</p>
            <Button className="h-11 w-full" onClick={accept} disabled={busy}>
              {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
              {t('team.invitation.accept')}
            </Button>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <Button variant="ghost" className="h-11 w-full" onClick={() => setDeclineOpen(true)} disabled={busy}>
          {t('team.invitation.decline')}
        </Button>
      </div>

      <ResponsiveModal
        open={declineOpen}
        onOpenChange={(open) => !declining && setDeclineOpen(open)}
        disableClose={declining}
        title={t('team.invitation.declineTitle')}
        description={t('team.invitation.declineBody')}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeclineOpen(false)} disabled={declining}>
              {t('common.actions.cancel')}
            </Button>
            <Button variant="destructive" onClick={decline} disabled={declining}>
              {declining && <Loader2 className="mr-2 size-4 animate-spin" />}
              {t('team.invitation.decline')}
            </Button>
          </>
        }
      >
        {null}
      </ResponsiveModal>
    </AuthLayout>
  );
}

function SignInForm({
  address,
  wrongAccount,
  busy,
  onSubmit,
}: {
  address: string;
  wrongAccount: boolean;
  busy: boolean;
  onSubmit: (identifier: string, password: string) => void;
}) {
  const { t } = useTranslation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!identifier.trim() || !password) return;
    onSubmit(identifier.trim(), password);
  };

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <p className="text-sm text-muted-foreground">
        {wrongAccount
          ? t('team.invitation.wrongAccount', { address })
          : t('team.invitation.signInWith', { address })}
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="invite-identifier">{t('team.invitation.identifier')}</Label>
        <Input
          id="invite-identifier"
          autoComplete="username"
          autoCapitalize="none"
          inputMode="email"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          aria-invalid={tried && !identifier.trim()}
          className="h-11"
        />
        {tried && !identifier.trim() && (
          <p className="text-xs text-destructive">{t('auth.validation.identifierRequired')}</p>
        )}
      </div>
      <PasswordInput
        id="invite-password"
        label={t('team.invitation.password')}
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
        error={tried && !password ? t('auth.validation.passwordRequired') : undefined}
      />
      <Button type="submit" className="h-11 w-full" disabled={busy}>
        {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
        {t('team.invitation.signInAndAccept')}
      </Button>
    </form>
  );
}

function RegisterForm({
  address,
  busy,
  onSubmit,
}: {
  address: string;
  busy: boolean;
  onSubmit: (displayName: string, password: string) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [terms, setTerms] = useState(false);
  const [tried, setTried] = useState(false);

  const unmet = PASSWORD_RULES.filter((rule) => !rule.test(password));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!name.trim() || unmet.length > 0 || !terms) return;
    onSubmit(name.trim(), password);
  };

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <p className="text-sm text-muted-foreground">{t('team.invitation.createFor', { address })}</p>
      <div className="space-y-1.5">
        <Label htmlFor="invite-name">{t('team.invitation.displayName')}</Label>
        <Input
          id="invite-name"
          autoComplete="name"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={tried && !name.trim()}
          className="h-11"
        />
        {tried && !name.trim() && <p className="text-xs text-destructive">{t('team.invitation.nameRequired')}</p>}
      </div>
      <PasswordInput
        id="invite-new-password"
        label={t('team.invitation.newPassword')}
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        hint={t('account.security.passwordHint')}
        error={tried && !password ? t('auth.validation.passwordRequired') : undefined}
      />
      {tried && password && unmet.length > 0 && (
        <ul className="space-y-0.5 text-xs text-destructive">
          {unmet.map((rule) => (
            <li key={rule.key}>{t(rule.key)}</li>
          ))}
        </ul>
      )}
      <div className="space-y-1.5">
        <div className="flex items-start gap-3">
          <Checkbox
            id="invite-terms"
            checked={terms}
            onCheckedChange={(checked) => setTerms(checked === true)}
            aria-invalid={tried && !terms}
            aria-required
            className="mt-0.5"
          />
          <Label htmlFor="invite-terms" className="block cursor-pointer text-sm font-normal leading-snug">
            <Trans
              i18nKey="auth.register.termsLabel"
              components={[<LegalLink key="terms" doc="terms" />, <LegalLink key="privacy" doc="privacy" />]}
            />
          </Label>
        </div>
        {tried && !terms && <p className="text-xs text-destructive">{t('auth.validation.termsRequired')}</p>}
      </div>
      <Button type="submit" className="h-11 w-full" disabled={busy}>
        {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
        {t('team.invitation.createAndJoin')}
      </Button>
    </form>
  );
}

function PasswordInput({
  id,
  label,
  autoComplete,
  value,
  onChange,
  hint,
  error,
}: {
  id: string;
  label: string;
  autoComplete: 'current-password' | 'new-password';
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
}) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          className="h-11 pr-11"
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? t('account.security.hidePassword') : t('account.security.showPassword')}
          className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground tap-target"
        >
          {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
