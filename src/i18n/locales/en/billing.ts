import { plural } from '../../types';

/** Billing: plan, credit wallet, media storage, checkout and payment methods. */
export const billing = {
    title: 'Billing',
    subtitle: 'Your plan, credits and payment methods',

    /** Subscription status on the vendor's own plan record. */
    status: {
        active: 'Active',
        pending_activation: 'Queued',
        expired: 'Expired',
        cancelled: 'Cancelled',
    },

    /** Billing term of a plan. */
    term: {
        never: 'Never expires',
        monthly: 'Monthly',
        months: 'Every {{count}} months',
        days: 'Every {{count}} days',
    },

    plan: {
        freePlan: 'Free plan',
        price: '{{price}} · {{term}}',
        info:
            'Your current subscription. Commission is what the platform takes per sale, and the ' +
            'credit allowance is what tops up your wallet each term. Hitting the product cap ' +
            "doesn't remove anything — it just stops you publishing more until you archive one " +
            'or upgrade.',
        renewsOrExpires: 'Renews / expires',
        neverExpires: 'Never expires',
        commission: 'Commission',
        creditAllowance: 'Credit allowance',
        activeProducts: 'Active products',
        activeListings: 'Live listings',
        /** Staff accounts the plan allows (team accounts). */
        teamMembers: 'Team accounts',
        teamMembersNone: 'None',
        pendingQueued: '{{name}} queued',
        pendingStarts: 'Starts when your current plan ends.',
        pendingStartsOn: 'Starts when your current plan ends on {{date}}.',
    },

    plans: {
        title: 'Plans',
        info:
            "Upgrade any time. A paid plan you buy now doesn't cut your current one short — it's " +
            'queued and starts the day the current one ends.',
        current: 'Current',
        free: 'Free',
        creditsOnActivation: '{{credits}} credits on activation',
        activeProductsFeature: '{{cap}} active products',
        activeListingsFeature: '{{cap}} live listings at once',
        unlimitedListings: 'Unlimited',
        commissionFeature: '{{percent}}% commission per sale',
        /** Plan card line: staff accounts. `{{count}}` is always 1 or more. */
        teamFeature: 'Team: up to {{count}} staff accounts',
        teamFeatureOne: 'Team: 1 staff account',
        teamFeatureNone: 'No team accounts',
        yourPlan: 'Your plan',
        defaultTier: 'Default tier',
        queued: 'Plan queued',
        choose: 'Choose plan',
        queuedHint: 'A plan is already queued to start when your current one ends.',
        switchTo: 'Switch to {{name}}',
        planSummary: '{{name}} plan',
    },

    credits: {
        title: 'Credit wallet',
        info:
            'Credits pay for AI product indexing and for WhatsApp messages to customers. They ' +
            'never expire, and your plan tops them up each term. A refunded or disputed top-up ' +
            'claws its credits back, which can push the balance below zero.',
        currentBalance: 'Current balance',
        negativeWarningProvider:
            'Your balance is below zero. Top up to keep new customers reaching you.',
        unit: 'credits',
        negativeWarning:
            'Your balance is negative after a refunded or disputed top-up. Credit-based features ' +
            '(AI indexing, WhatsApp messages) are paused until you top back up.',
        topUp: 'Top up',
        packCredits: '{{credits}} credits',
        buy: 'Buy',
        noPacks: 'No credit packs available right now.',
        buyTitle: 'Buy credits',
    },

    storage: {
        title: 'Media storage',
        used: '{{used}} of {{limit}} used',
        usedNoLimit: '{{used}} used · no limit',
        info:
            'Only product media counts toward this limit — download assets for digital products ' +
            'are excluded. Once you hit 100% new uploads are blocked until you free up space or ' +
            'upgrade, and media left unused for a long time may be removed.',
        usedLabel: 'Used',
        remaining: '{{size}} remaining',
        categories: {
            image: 'Images',
            video: 'Videos',
            document: 'Documents',
            audio: 'Audio',
            archive: 'Archives',
            other: 'Other',
        },
        fileCount: plural({ one: '{{count}} file', other: '{{count}} files' }),
        full: 'Your media storage is full. New uploads will be blocked until you free up space.',
        nearFull: "You've used {{percent}}% of your media storage.",
        freeUpSpace: 'Free up space',
        upgradePlan: 'Upgrade plan',
    },

    /** Saved payment methods (the wallet card + its add dialog). */
    methods: {
        title: 'Payment methods',
        info:
            'Saved mobile money wallets are ready to pick when you buy a plan or credits. Up to ' +
            "{{max}} methods. Deleting your default doesn't promote another one, so pick a new " +
            'default yourself.',
        atLimit: 'You can save up to {{max}} methods.',
        empty: 'No saved payment methods yet. Add one to speed up checkout.',
        default: 'Default',
        setDefault: 'Set default',
        removeAria: 'Remove payment method',
        removeTitle: 'Remove payment method?',
        removeDescription: "{{label}} will be removed. This can't be undone.",
        addTitle: 'Add payment method',
        addDescription: 'Save a mobile money wallet to speed up checkout.',
        phone: 'Mobile money number',
        phoneMismatch: 'This number is on {{detected}}. Choose {{detected}}, or enter a {{provider}} number.',
        useDetected: 'Use {{network}}',
        duplicate: 'You already saved this {{network}} number.',
        makeDefault: 'Set as default',
        makeDefaultHint: 'Pre-selected at checkout.',
        save: 'Save method',
    },

    methodType: {
        card: 'Card',
        mobile_money: 'Mobile money',
        bank_transfer: 'Bank transfer',
    },

    /** The plan / credit checkout dialog. */
    checkout: {
        savedMethods: 'Payment method',
        newMethod: 'New',
        payWith: 'Pay with',
        phone: 'Mobile money number',
        usdNotice:
            'Card payments are processed in USD; your bank may apply its own conversion. ' +
            "We'll show the exact dollar amount on the next step.",
        usdNoticeShort: 'Charged in USD; your bank may apply its own currency conversion.',
        nameOnCard: 'Name on card (optional)',
        nameOnCardPlaceholder: "Jane's Store",
        receiptEmail: 'Email for receipt (optional)',
        receiptEmailPlaceholder: 'vendor@example.com',
        continueToCard: 'Continue to card',
        confirmPayment: 'Confirm Payment · {{amount}}',
        cardDetails: 'Card details',
        willBeCharged: "You'll be charged",
        forSummary: 'for {{summary}} ({{amount}})',
        completingFor: 'Completing payment for {{summary}} ({{amount}})',
        pay: 'Pay {{amount}}',
        payNow: 'Pay now',
        /**
         * The SMS-code step some wallets need. It is the only checkout branch
         * where the vendor has NOT been charged by the time they see a prompt —
         * the code is what starts the charge — so the copy has to say that
         * outright, and must never imply the code completes the payment.
         */
        otpTitle: 'Enter the code we texted you',
        otpPrompt:
            'Orange Money has sent a one-time code to your phone. Enter it here to start the ' +
            'payment.',
        otpNoCharge:
            "You haven't been charged yet. Entering the code opens the payment prompt on your " +
            'phone — you still confirm it there.',
        otpLabel: 'SMS code',
        otpPlaceholder: '123456',
        otpSubmit: 'Continue',
        otpAttemptsLeft: plural({
            one: '{{count}} attempt left.',
            other: '{{count}} attempts left.',
        }),
        otpAttemptsExceeded:
            'Too many incorrect codes, so this payment was cancelled. Nothing was charged — ' +
            'start again to get a new code.',
        otpReconciling: 'This payment is no longer waiting for a code. Checking where it got to…',
        waiting: 'Waiting for payment…',
        phonePrompt: 'Confirm the payment prompt on your phone.',
        dialUssd: 'Dial {{code}} to approve.',
        keepOpen: 'This can take up to a couple of minutes. Keep this window open.',
        closeKeepProcessing: "Close (we'll keep processing)",
        redirectingToBank: 'Redirecting you to your bank to confirm the payment…',
        cardConfirmed: 'Card confirmed — applying your purchase…',
        confirmingPayment: 'Confirming your payment…',
        successTitle: 'Payment confirmed',
        successDescription: 'Your account has been updated.',
        failedTitle: 'Payment failed',
        failedDescription: 'The payment was not completed. No charge was made — you can try again.',
        timeoutTitle: 'Still processing',
        timeoutDescription:
            "We couldn't confirm the payment in time. If you completed it, your balance will " +
            'update shortly — check your history.',
        startOver: 'Start over',
        /** Shown after returning from a 3-D Secure bank redirect. */
        resumePending: "We're still confirming your card payment — it'll update here shortly.",
        resumeFailed: 'The card payment was not completed.',
        /** While the list of ways to pay (GET /payments/options) loads. */
        optionsLoading: 'Loading ways to pay…',
        optionsFailed: "We couldn't load the ways to pay. Check your connection and try again.",
        /** The server offers no way to pay online. Not an error — no retry. */
        onlineUnavailable: 'Online payment is unavailable right now.',
        onlineUnavailableHint: 'Please come back later.',
        /** Shown when the chosen wallet may send an SMS code after you confirm. */
        otpMayFollow: 'You may get an SMS code to confirm this payment.',
        /** The number belongs to another network than the one picked. Brand names are proper nouns. */
        phoneMismatch: 'This number belongs to {{detected}}. Pick {{detected}} above, or enter a number on {{chosen}}.',
        /** The picked way to pay was switched off after the dialog opened. */
        providerSwitchedOff: "{{brand}} can't be used right now. Pick another way to pay.",
        providerSwitchedOffAll: 'Online payment was just switched off. Please come back later.',
        /** The payment continues on a separate page. */
        redirectPrompt: 'Finish paying on the payment page, then come back here.',
        openPaymentPage: 'Open payment page',
        /** The amount is outside what this wallet accepts. Figures come from the server. */
        amountBelowMin: '{{brand}} payments start at {{min}}.',
        amountAboveMax: '{{brand}} payments stop at {{max}}.',
        /**
         * The step on the vendor's phone. The payee name and the code come from the
         * server. `<0>` makes the name stand out: someone not warned may refuse it.
         */
        handset: {
            dialTitle: 'Dial this code on your phone',
            dialBody:
                'No prompt will appear: nothing happens until you dial. Check the request is from ' +
                '<0>{{payee}}</0>, then enter your PIN.',
            promptTitle: 'Confirm the payment on your phone',
            promptBody: 'A request from <0>{{payee}}</0> will appear. Check the name, then enter your PIN.',
            otherBody: 'Check the request is from <0>{{payee}}</0>, then enter your PIN.',
            noPrompt: 'If no request appears, dial this code:',
            dialNow: 'Dial now',
            waiting: 'Waiting for your confirmation…',
            keepOpen: "This can take a few minutes. Come back to this screen when you're done.",
        },
    },

    /** The Stripe-hosted card fields. */
    cardForm: {
        unavailable: 'Card payments are unavailable right now.',
        loadFailed: 'Could not load the card form. Please try again.',
        loadingSecure: 'Loading secure card form…',
        notReady: 'Card form is not ready yet.',
        chargeFailed: 'Your card could not be charged. Please try again.',
        notCompleted: 'The card payment was not completed. Please try again.',
        failed: 'The card payment failed. Please try again.',
    },

    /** The decorative card visual in the checkout. */
    cardPreview: {
        cardType: 'Card type',
        fallbackBrand: 'CARD',
        holder: 'Card holder',
        valid: 'Valid',
        expiryPlaceholder: 'MM/YY',
    },

    settings: {
        title: 'Expiry reminders',
        info:
            "How far ahead of your plan's expiry date we warn you, so a lapse never catches you " +
            'off guard. Set it to 7 and a plan ending on the 30th triggers a reminder on the ' +
            '23rd. Between {{min}} and {{max}} days.',
        hintLabel: 'About the reminder window',
        hint: 'Days of notice before the plan expires. Between {{min}} and {{max}}.',
        daysLabel: 'Days before expiry',
    },

    /** Field-level validation. Referenced by the zod schema via key. */
    validation: {
        daysRequired: 'Enter a number of days',
        daysInteger: 'Must be a whole number',
        daysMin: 'Must be at least 0',
        daysMax: 'Must be at most 90',
        email: 'Enter a valid email, or leave it blank.',
        otpCode: 'Enter the 4 to 8 digit code from the SMS.',
    },

    toast: {
        planPurchased: 'Plan purchased',
        creditsAdded: 'Credits added',
        methodAdded: 'Payment method added',
        methodRemoved: 'Payment method removed',
        pickNewDefault: 'Pick a new default payment method.',
        settingsUpdated: 'Settings updated',
    },

    errors: {
        loadFailed: "We couldn't load your billing details. Please try again.",
        loadMethodsFailed: "We couldn't load your payment methods. Please try again.",
        loadSettingsFailed: "We couldn't load your billing settings. Please try again.",
        updateSettingsFailed: "We couldn't update your billing settings. Please try again.",
        defaultFailed: "We couldn't update your default payment method. Please try again.",
        removeMethodFailed: "We couldn't remove that payment method. Please try again.",
        methodFailed: "We couldn't save that payment method. Please try again.",
        paymentFailed: 'The payment could not be completed. Please try again.',
    },
} as const;

export default billing;
