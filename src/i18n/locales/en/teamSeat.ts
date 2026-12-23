/**
 * A team member's view of their own place in a shop: the "no access" screen,
 * the Profile tab they see instead of the owner's, their seat settings, and
 * the list of teams they belong to (api-doc/auth/workspaces.md § The staff
 * member's own seats).
 */
export default {
    noAccess: {
        body: 'Your role in this shop doesn’t include this screen. Ask the owner if you need it.',
    },
    home: {
        title: 'What you can open',
        empty: 'Your role doesn’t open any screens yet. Ask the owner to give you one.',
    },
    profile: {
        subtitle: 'Who you are in this shop, and your own settings',
        title: 'You in this shop',
        info: 'The owner chose your roles. They decide which screens you can open here.',
        signedInAs: 'Signed in as',
        shop: 'Shop',
        roles: 'Your role',
        noRoles: 'No role yet',
    },
    settings: {
        title: 'Your settings',
        info: 'These are only for you. The shop’s own settings stay as the owner set them.',
        notify: 'Send the shop’s alerts to me too',
        notifyHint: 'They also go to your own WhatsApp, Telegram or email, in the language below.',
        language: 'Language of your messages',
        timezone: 'Your time zone',
        sameAsShop: 'Same as the shop',
        saved: 'Your settings are saved.',
        saveFailed: 'We couldn’t save your settings. Please try again.',
        loadFailed: 'We couldn’t load your settings. Please try again.',
        retry: 'Try again',
    },
    teams: {
        title: 'Teams you belong to',
        info: 'Shops whose owner added you to their team. You can leave one at any time.',
        roles: 'Role: {{roles}}',
        current: 'Open now',
        paused: 'Paused by the owner',
        currentHint: 'To leave the shop you have open, switch to another of your workspaces first.',
        leave: 'Leave',
        leaveTitle: 'Leave {{shop}}?',
        leaveBody: 'You won’t be able to open this shop any more. The owner can invite you again.',
        leaveConfirm: 'Leave team',
        left: 'You left {{shop}}.',
        leaveFailed: 'We couldn’t take you off this team. Please try again.',
    },
} as const;
