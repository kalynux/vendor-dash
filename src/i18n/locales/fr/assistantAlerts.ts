export default {
    title: 'Alertes de l’assistant',
    subtitle: 'Votre assistant WhatsApp vous demande ici quand il a besoin de votre réponse.',
    loadFailed: 'Impossible de charger vos alertes. Veuillez réessayer.',
    empty: {
        title: 'Aucune alerte',
        body: 'Quand votre assistant WhatsApp a besoin de vous, sa question s’affiche ici.',
    },
    groups: {
        waiting: 'En attente de votre réponse',
        nothingWaiting: 'Rien n’attend votre réponse.',
        earlier: 'Plus tôt',
    },
    urgent: 'Urgent',
    inGroup: 'Dans {{group}}',
    draftLabel: 'Réponse proposée',
    editLabel: 'Votre réponse',
    sendEdited: 'Envoyer la réponse',
    sending: 'Envoi…',
    sent: 'Réponse envoyée',
    sendFailed: 'Votre réponse n’a pas pu être envoyée. Veuillez réessayer.',
    topUp: 'Recharger',
    gone: 'Cette alerte n’est plus disponible.',
    removedOn: 'Supprimée le {{date}}',
    status: {
        answered: 'Vous avez répondu : {{button}}',
        closed: 'Terminée',
    },
} as const;
