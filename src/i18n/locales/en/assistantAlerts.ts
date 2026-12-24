/**
 * The WhatsApp assistant's alerts (api-doc/n8n/vendor-tools/README.md § 3).
 *
 * Only the frame is ours. Each alert's title, text, suggested reply and button
 * labels are written by Vendor Tools in the vendor's language and shown as is.
 */
export default {
    title: 'Assistant alerts',
    subtitle: 'Your WhatsApp assistant asks you here when it needs your answer.',
    loadFailed: 'We couldn’t load your alerts. Please try again.',
    empty: {
        title: 'No alerts',
        body: 'When your WhatsApp assistant needs you, its question appears here.',
    },
    groups: {
        waiting: 'Waiting for you',
        nothingWaiting: 'Nothing is waiting for you.',
        earlier: 'Earlier',
    },
    urgent: 'Urgent',
    /** {{group}} = the WhatsApp group's name. */
    inGroup: 'In {{group}}',
    draftLabel: 'Suggested reply',
    editLabel: 'Your reply',
    sendEdited: 'Send reply',
    sending: 'Sending…',
    sent: 'Answer sent',
    sendFailed: 'Your answer couldn’t be sent. Please try again.',
    /** Opens the vendor's Vendor Tools page after an out-of-credit answer. */
    topUp: 'Top up',
    gone: 'This alert is no longer here.',
    /** Alerts are deleted 48 hours after they arrive. {{date}} = that moment. */
    removedOn: 'Removed on {{date}}',
    status: {
        /** {{button}} = the label of the button that was tapped, as the assistant wrote it. */
        answered: 'You answered: {{button}}',
        closed: 'Over',
    },
} as const;
