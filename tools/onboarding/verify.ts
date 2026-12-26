import {
  initialWhatsAppStep,
  isPhoneStillRequired,
  isPhoneUnverifiedError,
  unmaskPhone,
  whatsAppStepFromStatus,
  type WhatsAppStep,
} from '@/onboarding/whatsapp-step';
import { unsavedLanguagePick } from '@/onboarding/language-pick';
import { displayLocale } from '@/i18n/config';
import { ApiError, type AuthMeVendorResponse, type OnboardingPhoneStatus } from '@/types/api';
import { onboarding as en } from '@/i18n/locales/en/onboarding';
import { onboarding as fr } from '@/i18n/locales/fr/onboarding';

/**
 * Who is asked to confirm their WhatsApp number, and when "Later" is offered.
 * Same pattern as `mobileauth:verify`: the real modules, bundled and run in node.
 *
 * Run with `npm run onboarding:verify`.
 */

let failures = 0;

function eq(actual: unknown, expected: unknown, message: string): void {
  const same = JSON.stringify(actual) === JSON.stringify(expected);
  if (same) {
    console.log(`  PASS  ${message}`);
    return;
  }
  failures += 1;
  console.error(`  FAIL  ${message}\n          expected: ${JSON.stringify(expected)}\n          actual:   ${JSON.stringify(actual)}`);
}

interface Who {
  step?: number;
  verified?: boolean;
  kind?: 'seller' | 'provider';
  staff?: boolean;
}

function session({ step = 1, verified = false, kind, staff = false }: Who): AuthMeVendorResponse {
  return {
    user: { _id: staff ? 'member' : 'owner', login_phone: '+237650123456', roles: ['vendor'], status: 'active' },
    role: 'vendor',
    vendorKind: kind,
    role_entity: { _id: 'v1', user_id: 'owner', onboarding_step: step, phone_verified: verified },
  } as unknown as AuthMeVendorResponse;
}

const start = (who: Who, postponed = false): WhatsAppStep['state'] =>
  initialWhatsAppStep(session(who), postponed).state;

console.log('\nWho is asked');
eq(start({ step: 1 }), 'checking', 'a new seller with an unconfirmed number');
eq(start({ step: 3 }), 'checking', 'a seller part-way through onboarding');
eq(start({ step: 0 }), 'clear', 'never a seller who finished onboarding');
eq(start({ step: 1, verified: true }), 'clear', 'never a confirmed number');
eq(start({ step: 0, kind: 'provider' }), 'checking', 'a service provider, although they have no steps');
eq(start({ step: 0, kind: 'provider', verified: true }), 'clear', 'not a confirmed service provider');
eq(start({ step: 1, staff: true }), 'clear', "not a team member: the code would confirm the member's own phone");
eq(start({ step: 0, kind: 'provider', staff: true }), 'clear', "nor a service provider's team member");
eq(start({ step: 1 }, true), 'clear', 'not again after "Later"');
eq(initialWhatsAppStep(null, false).state, 'clear', 'nobody when signed out');

console.log('\nWhat the server answer means');
const answer = (status?: OnboardingPhoneStatus | null, kind: 'seller' | 'provider' = 'seller') =>
  whatsAppStepFromStatus(status, kind);
eq(answer({ required: true, verified: false }), { state: 'show', canPostpone: false }, 'required, seller: shown, no "Later"');
eq(answer({ required: true, verified: false }, 'provider'), { state: 'show', canPostpone: true }, 'required, service provider: "Later" stays');
eq(answer({ required: false, verified: false }), { state: 'show', canPostpone: true }, 'switch off: shown, with "Later"');
eq(answer({ required: false, verified: true }), { state: 'clear' }, 'confirmed: skipped');
eq(answer(undefined), { state: 'clear' }, 'an older server says nothing: skipped');
eq(answer(null), { state: 'clear' }, 'a null block: skipped');

console.log('\nAfter an accepted code');
eq(isPhoneStillRequired({ required: true, verified: false }), true, 'still wanted: the screen stays');
eq(isPhoneStillRequired({ required: false, verified: true }), false, 'confirmed: the screen closes');
eq(isPhoneStillRequired(undefined), false, 'an older server: the screen closes');

console.log('\nThe refusal that opens the screen');
eq(isPhoneUnverifiedError(new ApiError(422, 'ONBOARDING_PHONE_UNVERIFIED', 'x')), true, 'its own code');
eq(isPhoneUnverifiedError(new ApiError(422, 'LISTING_INCOMPLETE', 'x')), false, 'no other 422');
eq(isPhoneUnverifiedError(new Error('ONBOARDING_PHONE_UNVERIFIED')), false, 'not a plain error');

console.log('\nShowing the full number');
const MASKED = '+237•••••3456';
eq(unmaskPhone(MASKED, ['+237650123456']), '+237650123456', 'the number this session holds');
eq(unmaskPhone(MASKED, ['+237650129999', '+237650123456']), '+237650123456', 'the one that matches');
eq(unmaskPhone(MASKED, ['+237650129999', null, undefined]), null, 'never a number that does not match');
eq(unmaskPhone(null, ['+237650123456']), null, 'nothing when the account has no number');

console.log('\nSaving the picked language before a code');
const speaking = (language: string | null, staff = false) => {
  const s = session({ staff });
  s.role_entity.preferred_language = language;
  return s;
};
eq(unsavedLanguagePick(speaking('en'), 'fr'), 'fr', 'French picked, account in English: saved');
eq(unsavedLanguagePick(speaking(null), 'fr'), 'fr', 'an account with no language yet: saved');
eq(unsavedLanguagePick(speaking('fr'), 'fr'), null, 'already the same: nothing to save');
eq(unsavedLanguagePick(speaking('fr'), null), null, 'nothing picked by hand: nothing to save');
eq(unsavedLanguagePick(speaking('en', true), 'fr'), null, "never a team member's pick on the business");
const unsure = speaking('en');
delete (unsure.role_entity as { user_id?: string }).user_id;
eq(unsavedLanguagePick(unsure, 'fr'), null, 'nor when the owner cannot be told from a member');
eq(unsavedLanguagePick(null, 'fr'), null, 'nobody when signed out');

console.log('\nThe language an account is created in, and shown in');
eq(displayLocale('fr'), 'fr', 'French on screen: French');
eq(displayLocale('fr-CM'), 'fr', 'a French phone: French');
eq(displayLocale('ar'), 'en', 'an unfinished language reads as English, never mirrored English');
eq(displayLocale(null), 'en', 'no language: English');

console.log('\nWording');
eq(Object.keys(fr.whatsapp).sort(), Object.keys(en.whatsapp).sort(), 'English and French carry the same texts');

console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`}\n`);
process.exit(failures === 0 ? 0 : 1);
