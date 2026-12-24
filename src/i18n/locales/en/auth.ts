/**
 * The in-app authentication screens.
 *
 * These exist for the native builds. On the web the dashboard has always sent
 * vendors to sign in on the main site and inherited the session cookie — there
 * is nowhere for a packaged app to come back to, so it signs in for itself.
 * See `src/pages/auth/`.
 */
export const auth = {
    /** Shared across the four screens. */
    brand: {
        name: 'Wi-Vendor',
        tagline: 'Your Wi-Mall storefront, in your pocket.',
    },

    login: {
        title: 'Welcome back',
        subtitle: 'Sign in to manage your storefront, orders and payouts.',
        /** The two ways in — labels for the tab strip above the identifier. */
        tabs: {
            phone: 'Phone',
            email: 'Email',
        },
        phoneLabel: 'Phone number',
        phoneHint: 'The number you signed up with.',
        emailLabel: 'Email address',
        emailPlaceholder: 'you@example.com',
        emailHint: 'The email you signed up with.',
        passwordLabel: 'Password',
        passwordPlaceholder: 'Your password',
        submit: 'Sign in',
        submitting: 'Signing in…',
        forgot: 'Forgot your password?',
        noAccount: 'New to Wi-Mall?',
        createAccount: 'Create a vendor account',
        showPassword: 'Show password',
        hidePassword: 'Hide password',
    },

    register: {
        kindQuestion: 'What will you do on Wi-Mall?',
        kindSeller: 'Sell products and services',
        kindSellerHint: 'Customers order and pay on Wi-Mall. You pay a commission on each order.',
        kindProvider: 'Advertise a service business',
        kindProviderHint: 'Customers find you and unlock your contacts. You pay per contact, in credits. No orders, no commission.',
        kindPermanent: 'You can’t change this choice later.',
        subtitleProvider: 'A few details now, then you create your first listing.',
        businessHintProvider: 'The name customers see on your listings.',
        title: 'Create your vendor account',
        subtitle: 'A few details now, and we will set up your storefront next.',
        nameLabel: 'Your name',
        namePlaceholder: 'Amina Nkeng',
        businessLabel: 'Business name',
        businessPlaceholder: 'Amina Fabrics',
        businessHint: 'This is what customers see on your storefront. You can change it later.',
        phoneLabel: 'Phone number',
        emailLabel: 'Email',
        emailPlaceholder: 'you@example.com',
        emailHint: 'Optional, but it is how you recover a forgotten password.',
        passwordLabel: 'Password',
        passwordHint: 'At least 8 characters.',
        confirmLabel: 'Confirm password',
        referralLabel: 'Referral code',
        submit: 'Create account',
        submitting: 'Creating your account…',
        haveAccount: 'Already have an account?',
        signIn: 'Sign in',
        /** Checkbox label. <0> = Terms of Service link, <1> = Privacy Policy link. */
        termsLabel: 'I agree to the <0>Terms of Service</0> and <1>Privacy Policy</1>.',
    },

    forgot: {
        title: 'Reset your password',
        subtitle: 'Tell us the phone number or email on your account and we will send a reset link.',
        identifierLabel: 'Phone or email',
        submit: 'Send reset link',
        submitting: 'Sending…',
        sentTitle: 'Check your messages',
        sentBody:
            'If an account exists for {{identifier}}, a reset link is on its way. The link expires in one hour.',
        backToLogin: 'Back to sign in',
        resend: 'Send it again',
    },

    reset: {
        title: 'Choose a new password',
        subtitle: 'Pick something you have not used here before.',
        passwordLabel: 'New password',
        confirmLabel: 'Confirm new password',
        submit: 'Save new password',
        submitting: 'Saving…',
        done: 'Password updated. Sign in with your new password.',
        missingToken: 'This reset link is incomplete. Request a new one.',
        requestNew: 'Request a new link',
    },

    /**
     * Fingerprint / face sign-in. Native only — the web build never renders any
     * of this, because `biometricLoginStatus()` answers "no biometry" there.
     *
     * `{{method}}` is always the device's own name for what it is about to show
     * (`method.*` below), so the app's wording and the system dialog's heading
     * agree. Never write "biometrics" into a sentence here.
     */
    biometric: {
        method: {
            generic: 'biometrics',
            touchId: 'Touch ID',
            faceId: 'Face ID',
            fingerprint: 'your fingerprint',
            face: 'face unlock',
            iris: 'iris unlock',
        },

        signInWith: 'Sign in with {{method}}',
        asAccount: 'as {{identifier}}',
        orDivider: 'or',

        /** The three strings the OS dialog renders. */
        promptTitle: 'Wi-Vendor',
        unlockReason: 'Confirm {{method}} to sign in.',
        enableReason: 'Confirm {{method}} to turn on quick sign-in.',

        optInLabel: 'Next time, sign in with {{method}}',
        optInHint:
            'Your sign-in details are kept in this phone’s secure storage and are only released to the app after your phone confirms it is you.',

        enabled: 'You can now sign in with {{method}}.',
        enableFailed: 'Could not turn that on. You can try again next time you sign in.',
        noLongerAvailable:
            'This phone no longer has a fingerprint or face set up, so quick sign-in has been turned off.',
        rejected:
            'Your password has changed since you set this up. Sign in with your password once, and you can turn it back on.',
    },

    /**
     * Client-side validation. Keys, not sentences, in the zod schemas — the
     * resolver looks them up so a message follows the vendor's language.
     */
    validation: {
        identifierRequired: 'Enter your phone number or email.',
        identifierInvalid: 'Enter a valid phone number or email address.',
        emailRequired: 'Enter your email address.',
        passwordRequired: 'Enter your password.',
        passwordTooShort: 'Use at least 8 characters.',
        confirmMismatch: 'The two passwords do not match.',
        nameRequired: 'Enter your name.',
        businessRequired: 'Enter your business name.',
        termsRequired: 'Please accept the Terms of Service and Privacy Policy to continue.',
    },

    errors: {
        loginFailed: 'Could not sign you in. Check your details and try again.',
        registerFailed: 'Could not create your account. Please try again.',
        forgotFailed: 'Could not send the reset link. Please try again.',
        resetFailed: 'Could not update your password. The link may have expired.',
    },

    /** The web build's redirect card — sign-in lives on the main site there. */
    web: {
        title: 'Wi-Vendor',
        description: 'Please log in via the main site to access your vendor dashboard.',
        goToLogin: 'Go to login',
    },

    /**
     * Team accounts: one person can work in several shops — their own, and
     * others as a team member. The picker after sign-in and the header switcher.
     * "Shop" in the words, never "workspace": this app only lists shops.
     */
    workspaces: {
        title: 'Where do you want to work?',
        subtitle: 'Your account works in more than one shop. Choose one to open.',
        switchTitle: 'Switch shop',
        switchSubtitle: 'Choose the shop to open.',
        switchAction: 'Switch shop',
        otherAccount: 'Sign in with another account',
        backToDashboard: 'Back to the dashboard',
        ownShop: 'Your shop',
        teamMember: 'Team member',
        unnamed: 'Shop without a name',
        current: 'Open now',
        empty: 'There is no shop to open here.',
        ticketExpired: 'That took too long. Please sign in again.',
        chooseFailed: 'Could not open that shop. Please sign in again.',
        switchFailed: 'Could not open that shop. Please try again.',
        loadFailed: 'Could not load your shops.',
        /** A handoff to an app the server has no address for. `{{app}}` is one of `apps`. */
        openOtherApp: 'This one opens in the {{app}}. Open it there.',
        apps: {
            customer: 'Wi-Mall website',
            vendor: 'Wi-Vendor app',
            agency: 'agency app',
            agent: 'agent app',
        },
        /** Second line of a shop that cannot be opened now. */
        unavailable: {
            suspended: 'Your access is paused',
            businessSuspended: 'This shop is suspended',
            businessUnavailable: 'This business is unavailable right now',
        },
    },

    /** Why the person is on the sign-in screen — see `SignedOutNoticeBanner`. */
    notice: {
        vendorSuspended:
            'This shop has been suspended, so the dashboard is unavailable. Contact support to have it reviewed.',
        businessUnavailable: 'This business is unavailable right now',
        seatSuspended: 'The owner has paused your access to this shop.',
        seatRemoved: 'You are no longer on this shop’s team.',
        otherWorkspacesHint: 'Your other shops still work. Sign in again to choose one.',
        shopperAccount: 'This is a shopper account. To shop, use the Wi-Mall website.',
        otherApp: 'Your workspaces are in another Wi-Mall app.',
        otherAppHint: 'Sign in with the agency dashboard or the Wi-Mall agent app.',
        noWorkspace: 'There is no shop on this account yet.',
        /**
         * The apps the server names with "your workspaces are elsewhere" (since 2026-12-24).
         * `open` = the button; `name` = plain text when the server has no address for it.
         */
        apps: {
            vendor: { open: 'Open the vendor app', name: 'The Wi-Vendor app' },
            agency: { open: 'Open the agency app', name: 'The agency app' },
            agent: { open: 'Open the agent app', name: 'The agent app' },
            customer: { open: 'Shop on the website', name: 'The Wi-Mall website' },
        },
    },

    /** `/auth/handoff` — arriving from the main site or another app with a short code. */
    handoff: {
        opening: 'Opening your shop…',
        failed: 'That link has expired. Please sign in again.',
    },
} as const;

export default auth;
