import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { OnboardingLayout } from '@/onboarding/OnboardingLayout';
import { useOnboarding } from '@/onboarding/store/onboarding.store';
import { unmaskPhone } from '@/onboarding/whatsapp-step';
import { PhoneInput } from '@/components/phone';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { cancelPhoneChange, requestPhoneChange } from '@/services/contact-change.service';
import {
    confirmPhoneVerification,
    fetchPhoneVerificationState,
    phoneVerificationAttemptsLeft,
    requestPhoneVerificationCode,
} from '@/services/phone-verification.service';
import { formatPhoneInternational, isValidPhone } from '@/lib/phone';
import { SUPPORT_EMAIL } from '@/lib/support';
import { ApiError } from '@/types/api';
import { useApiError, useFormatters, useTranslation } from '@/i18n';

const CODE_LENGTH = 6;

/** The server's default wait; its own `retryAfterSeconds` replaces it on a refusal. */
const RESEND_COOLDOWN_SECONDS = 60;

const FORM_ID = 'confirm-whatsapp-form';

/** `send` — show the number. `code` — type the code. `number` — correct the number. */
type Phase = 'send' | 'code' | 'number';

const hasCode = (err: unknown, ...codes: string[]) =>
    err instanceof ApiError && codes.includes(err.code);

/**
 * "Confirm your WhatsApp number" — the first part of onboarding, in front of
 * step 1 (and in front of the dashboard for a service provider, who has no
 * steps). Rendered by `OnboardingGuard`; the rules are in `whatsapp-step.ts`.
 *
 * One screen, one main button, three short phases. The Security tab has the same
 * flow as a settings row (`ContactDetailsSection`) over the same services.
 *
 * ⛔ A refused send never says "message our WhatsApp bot": every route has been
 * tried by then (api-doc/me/phone-verification.md).
 */
export function ConfirmWhatsApp() {
    const { t } = useTranslation();
    const fmt = useFormatters();
    const apiError = useApiError();
    const { session, whatsAppStep, postponeWhatsAppStep, finishWhatsAppStep, saveLanguagePick } =
        useOnboarding();
    const canPostpone = whatsAppStep.state === 'show' && whatsAppStep.canPostpone;

    const [loading, setLoading] = useState(true);
    const [phase, setPhase] = useState<Phase>('send');
    const [busy, setBusy] = useState<null | 'send' | 'confirm' | 'number'>(null);
    const [formError, setFormError] = useState<string | null>(null);

    // ── The number ────────────────────────────────────────────────────────────
    const [masked, setMasked] = useState<string | null>(null);
    /** A change waits for its code, so the code proves the new number. */
    const [changePending, setChangePending] = useState(false);
    /** The number as typed here — the one case where the full number is certain. */
    const [typedNumber, setTypedNumber] = useState<string | null>(null);
    const [draft, setDraft] = useState('');
    const [numberError, setNumberError] = useState<string | null>(null);
    /** The account has no number: nothing to go back to from the number field. */
    const [noNumber, setNoNumber] = useState(false);

    // ── The code ──────────────────────────────────────────────────────────────
    const [code, setCode] = useState('');
    const [codeError, setCodeError] = useState<string | null>(null);
    const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
    const [expiresAt, setExpiresAt] = useState<string | null>(null);
    /**
     * Whether the number shown is the one the last code went to.
     *
     * ⚠ The 60-second wait belongs to the account, not to the number. Correct a
     * wrong number inside it and the send is refused while the live code is still
     * on its way to the OLD number — so the screen must count down, not claim a
     * code was sent.
     */
    const codeMatchesNumber = useRef(true);

    // ── Waiting and refusals ──────────────────────────────────────────────────
    const [resendAt, setResendAt] = useState<number | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const [deliveryError, setDeliveryError] = useState<string | null>(null);
    /** Support is offered from the second refusal in a row, as the doc asks. */
    const [deliveryFailures, setDeliveryFailures] = useState(0);

    const cooldownLeft = resendAt === null ? 0 : Math.max(0, Math.ceil((resendAt - now) / 1000));
    const startCooldown = (seconds: number) => {
        setResendAt(Date.now() + seconds * 1000);
        setNow(Date.now());
    };

    useEffect(() => {
        if (resendAt === null) return;
        const id = window.setInterval(() => {
            setNow(Date.now());
            if (Date.now() >= resendAt) window.clearInterval(id);
        }, 1000);
        return () => window.clearInterval(id);
    }, [resendAt]);

    useEffect(() => {
        let cancelled = false;
        fetchPhoneVerificationState()
            .then((state) => {
                if (cancelled) return;
                setMasked(state.phoneMasked);
                setChangePending(state.completesPendingChange);
                if (!state.phoneMasked) {
                    setNoNumber(true);
                    setPhase('number');
                } else if (state.pending) {
                    // Reading the code means leaving for WhatsApp, and a phone may
                    // drop this page meanwhile. Back here, the code still works.
                    setExpiresAt(state.expiresAt);
                    setPhase('code');
                }
            })
            // The server picks the number to send to, so the button works without it.
            .catch(() => undefined)
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, []);

    const fullNumber =
        typedNumber ??
        (changePending
            ? null
            : unmaskPhone(masked, [session?.user.login_phone, session?.role_entity.phone]));
    const phone = fullNumber ? formatPhoneInternational(fullNumber) : masked;

    const clearCode = () => {
        setCode('');
        setCodeError(null);
        setAttemptsLeft(null);
    };

    const sendCode = useCallback(async () => {
        setBusy('send');
        setFormError(null);
        try {
            // First, because the server writes the message in the profile's
            // language. Here rather than on arrival: the language can also be
            // changed in this screen's header.
            await saveLanguagePick();
            const result = await requestPhoneVerificationCode();
            codeMatchesNumber.current = true;
            setMasked(result.phoneMasked);
            setExpiresAt(result.expiresAt);
            startCooldown(RESEND_COOLDOWN_SECONDS);
            setDeliveryError(null);
            setDeliveryFailures(0);
            clearCode();
            setPhase('code');
        } catch (err) {
            if (hasCode(err, 'PHONE_VERIFICATION_DELIVERY_FAILED')) {
                // No wait was started, so the same button works again at once.
                setDeliveryError(apiError.resolve(err));
                setDeliveryFailures((n) => n + 1);
            } else if (hasCode(err, 'PHONE_VERIFICATION_RESEND_TOO_SOON')) {
                startCooldown((err as ApiError).retryAfterSeconds ?? RESEND_COOLDOWN_SECONDS);
                setPhase(codeMatchesNumber.current ? 'code' : 'send');
            } else if (hasCode(err, 'PHONE_VERIFICATION_NO_TARGET')) {
                setNoNumber(true);
                setPhase('number');
            } else {
                setFormError(apiError.resolve(err, { fallbackKey: 'account.contact.errors.actionFailed' }));
            }
        } finally {
            setBusy(null);
        }
    }, [apiError, saveLanguagePick]);

    const submitCode = async (value: string) => {
        if (busy !== null || value.length !== CODE_LENGTH) return;
        setBusy('confirm');
        setCodeError(null);
        try {
            const result = await confirmPhoneVerification(value);
            if (await finishWhatsAppStep(result)) {
                toast.success(t('account.contact.phoneVerified'));
                return;
            }
            clearCode();
            setResendAt(null);
            setPhase('send');
            setFormError(t('onboarding.whatsapp.stillUnconfirmed'));
        } catch (err) {
            setCode('');
            setAttemptsLeft(phoneVerificationAttemptsLeft(err));
            setCodeError(apiError.resolve(err, { fallbackKey: 'account.contact.errors.actionFailed' }));
            // Both destroy the code, so a new one must be available right away.
            if (hasCode(err, 'PHONE_VERIFICATION_TOO_MANY_ATTEMPTS', 'PHONE_VERIFICATION_CODE_EXPIRED')) {
                setResendAt(null);
                setExpiresAt(null);
            }
        } finally {
            setBusy(null);
        }
    };

    const openNumber = () => {
        setDraft('');
        setNumberError(null);
        setFormError(null);
        setDeliveryError(null);
        setPhase('number');
    };

    const submitNumber = async () => {
        if (busy !== null || !isValidPhone(draft)) return;
        setBusy('number');
        setNumberError(null);
        let unchanged = draft === typedNumber;
        try {
            await requestPhoneChange(draft);
            setChangePending(true);
        } catch (err) {
            // They typed the number the account already has. With no change
            // waiting that is simply "yes, this one"; otherwise it means going
            // back to it, which is dropping the change.
            if (!hasCode(err, 'CONTACT_CHANGE_SAME_IDENTIFIER')) {
                setNumberError(apiError.resolve(err, { fallbackKey: 'account.contact.errors.actionFailed' }));
                setBusy(null);
                return;
            }
            unchanged = !changePending;
            if (changePending) {
                try {
                    await cancelPhoneChange();
                } catch (cancelErr) {
                    if (!hasCode(cancelErr, 'CONTACT_CHANGE_NOT_PENDING')) {
                        setNumberError(
                            apiError.resolve(cancelErr, { fallbackKey: 'account.contact.errors.actionFailed' }),
                        );
                        setBusy(null);
                        return;
                    }
                }
                setChangePending(false);
            }
        }
        if (!unchanged) {
            codeMatchesNumber.current = false;
            setExpiresAt(null);
        }
        setTypedNumber(draft);
        setNoNumber(false);
        clearCode();
        setPhase('send');
        await sendCode();
    };

    // ── The buttons ───────────────────────────────────────────────────────────

    const primaryClass = 'w-full h-12 text-base font-semibold gap-2';
    const later = canPostpone && (
        <Button
            type="button"
            variant="ghost"
            disabled={busy !== null}
            onClick={postponeWhatsAppStep}
            className="w-full h-11 text-muted-foreground"
        >
            {t('onboarding.whatsapp.later')}
        </Button>
    );

    const ctaSlot = (
        <div className="space-y-2">
            {phase === 'send' && (
                <Button
                    type="button"
                    disabled={loading || busy !== null || cooldownLeft > 0}
                    onClick={() => void sendCode()}
                    className={primaryClass}
                >
                    {busy === 'send' && <Loader2 className="w-4 h-4 animate-spin" />}
                    {cooldownLeft > 0
                        ? t('onboarding.whatsapp.sendIn', { seconds: cooldownLeft })
                        : t(deliveryError ? 'common.actions.retry' : 'account.contact.sendCode')}
                    {busy !== 'send' && cooldownLeft === 0 && !deliveryError && (
                        <ChevronRight className="w-4 h-4" />
                    )}
                </Button>
            )}
            {phase === 'code' && (
                <Button
                    type="submit"
                    form={FORM_ID}
                    disabled={busy !== null || code.length !== CODE_LENGTH}
                    className={primaryClass}
                >
                    {busy === 'confirm' && <Loader2 className="w-4 h-4 animate-spin" />}
                    {t('onboarding.whatsapp.confirm')}
                </Button>
            )}
            {phase === 'number' && (
                <Button
                    type="submit"
                    form={FORM_ID}
                    disabled={busy !== null || !isValidPhone(draft)}
                    className={primaryClass}
                >
                    {busy !== null && <Loader2 className="w-4 h-4 animate-spin" />}
                    {t('account.contact.sendCode')}
                </Button>
            )}
            {/* One way out at a time: Cancel while correcting the number, Later otherwise. */}
            {phase === 'number' && !noNumber ? (
                <Button
                    type="button"
                    variant="ghost"
                    disabled={busy !== null}
                    onClick={() => setPhase(expiresAt ? 'code' : 'send')}
                    className="w-full h-11 text-muted-foreground"
                >
                    {t('common.actions.cancel')}
                </Button>
            ) : (
                later
            )}
        </div>
    );

    const wrongNumber = (
        <Button
            type="button"
            variant="link"
            disabled={busy !== null}
            onClick={openNumber}
            className="h-auto p-0 text-sm"
        >
            {t('onboarding.whatsapp.wrongNumber')}
        </Button>
    );

    return (
        <OnboardingLayout ctaSlot={ctaSlot}>
            <div className="space-y-2 mb-8">
                <h1 className="text-2xl font-bold">
                    {t(
                        phase === 'code'
                            ? 'onboarding.whatsapp.codeHeading'
                            : phase === 'number'
                              ? 'onboarding.whatsapp.numberHeading'
                              : 'onboarding.whatsapp.heading',
                    )}
                </h1>
                <p className="text-muted-foreground text-sm">
                    {phase === 'code'
                        ? phone
                            ? t('account.contact.codeSentTo', { phone })
                            : t('account.contact.codeSent')
                        : t(
                              phase === 'number'
                                  ? 'onboarding.whatsapp.numberSubheading'
                                  : session?.role_entity.status === 'pending_verification'
                                    ? 'onboarding.whatsapp.subheadingActivates'
                                    : 'onboarding.whatsapp.subheading',
                          )}
                </p>
            </div>

            {formError && (
                <div
                    role="alert"
                    className="mb-6 p-3 text-sm bg-destructive/10 text-destructive rounded-lg border border-destructive/20"
                >
                    {formError}
                </div>
            )}

            {phase === 'send' &&
                (loading ? (
                    <div className="space-y-2">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-8 w-56" />
                    </div>
                ) : (
                    <div className="space-y-1">
                        {phone && (
                            <>
                                <p className="text-sm text-muted-foreground">
                                    {t('onboarding.whatsapp.numberLabel')}
                                </p>
                                {/* `ltr`: a phone number reads left to right in Arabic too. */}
                                <p dir="ltr" className="text-xl font-semibold tabular-nums rtl:text-end">
                                    {phone}
                                </p>
                            </>
                        )}
                        <div className="pt-2">{wrongNumber}</div>
                    </div>
                ))}

            {phase === 'code' && (
                <form
                    id={FORM_ID}
                    noValidate
                    onSubmit={(e) => {
                        e.preventDefault();
                        void submitCode(code);
                    }}
                    className="space-y-4"
                >
                    <div className="space-y-2">
                        <Label htmlFor="whatsapp-code">{t('account.contact.codeLabel')}</Label>
                        <Input
                            id="whatsapp-code"
                            value={code}
                            onChange={(e) => {
                                const next = e.target.value.replace(/[^0-9]/g, '').slice(0, CODE_LENGTH);
                                setCode(next);
                                setCodeError(null);
                                // Sent on the sixth digit: on a phone the keyboard hides
                                // the button bar.
                                if (next.length === CODE_LENGTH && next !== code) void submitCode(next);
                            }}
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            enterKeyHint="done"
                            autoFocus
                            placeholder={t('account.contact.codePlaceholder')}
                            aria-invalid={!!codeError}
                            aria-describedby={codeError ? 'whatsapp-code-error' : undefined}
                            // Not `disabled`: that would drop the focus and close the keyboard.
                            readOnly={busy === 'confirm'}
                            className="h-14 max-w-[15rem] text-center text-2xl md:text-2xl tabular-nums tracking-[0.35em] placeholder:text-muted-foreground/40"
                        />
                        {codeError && (
                            <p id="whatsapp-code-error" role="alert" className="text-sm text-destructive">
                                {codeError}
                                {attemptsLeft !== null && (
                                    <> {t('account.contact.attemptsLeft', { count: attemptsLeft })}</>
                                )}
                            </p>
                        )}
                        {expiresAt && !codeError && (
                            <p className="text-sm text-muted-foreground">
                                {t('account.contact.codeExpires', { when: fmt.relativeTime(expiresAt) })}
                            </p>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
                        {cooldownLeft > 0 ? (
                            <span className="text-sm text-muted-foreground tabular-nums">
                                {t('account.contact.resendIn', { seconds: cooldownLeft })}
                            </span>
                        ) : (
                            <Button
                                type="button"
                                variant="link"
                                disabled={busy !== null}
                                onClick={() => void sendCode()}
                                className="h-auto p-0 text-sm"
                            >
                                {busy === 'send' && <Loader2 className="size-3.5 animate-spin" />}
                                {t('account.contact.resendCode')}
                            </Button>
                        )}
                        {wrongNumber}
                    </div>
                </form>
            )}

            {phase === 'number' && (
                <form
                    id={FORM_ID}
                    noValidate
                    onSubmit={(e) => {
                        e.preventDefault();
                        void submitNumber();
                    }}
                    className="space-y-2"
                >
                    <Label htmlFor="whatsapp-number">{t('onboarding.whatsapp.numberLabel')}</Label>
                    <PhoneInput
                        id="whatsapp-number"
                        value={draft}
                        onChange={(next) => {
                            setDraft(next);
                            setNumberError(null);
                        }}
                        error={numberError ?? undefined}
                        disabled={busy !== null}
                        autoFocus
                        className="h-11"
                    />
                </form>
            )}

            {/* Neutral, not red: a refused send is temporary, and a code that
                arrived earlier still works. */}
            {deliveryError && (
                <Alert className="mt-6">
                    <AlertDescription className="space-y-2">
                        <p>{deliveryError}</p>
                        {deliveryFailures > 1 && (
                            <p>
                                {t('account.contact.deliverySupportHint')}{' '}
                                <a
                                    href={`mailto:${SUPPORT_EMAIL}`}
                                    className="font-medium text-primary underline underline-offset-4"
                                >
                                    {SUPPORT_EMAIL}
                                </a>
                            </p>
                        )}
                    </AlertDescription>
                </Alert>
            )}
        </OnboardingLayout>
    );
}
