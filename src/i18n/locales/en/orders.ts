import { plural } from '../../types';

/** Orders list, filters, bulk actions and the order detail surfaces. */
export const orders = {
    title: 'Orders',
    subtitle: 'Manage and track customer orders',

    empty: {
        title: 'No orders found',
        description: 'Orders placed in your store will appear here.',
        filtered: 'No orders match your filters.',
    },

    columns: {
        order: 'Order',
        customer: 'Customer',
        date: 'Date',
        items: 'Items',
        total: 'Total',
        status: 'Status',
        payment: 'Payment',
        delivery: 'Delivery',
        actions: 'Actions',
    },

    /** Order fulfilment status — the `OrderStatus` enum. */
    status: {
        pending: 'Pending',
        processing: 'Processing',
        partiallyShipped: 'Partially Shipped',
        shipped: 'Shipped',
        partiallyDelivered: 'Partially Delivered',
        delivered: 'Delivered',
        fulfilled: 'Fulfilled',
        cancelled: 'Cancelled',
        returned: 'Returned',
    },

    /** Payment status — the `PaymentStatus` enum. */
    paymentStatus: {
        pending: 'Pending',
        awaitingPayment: 'Awaiting Payment',
        partiallyPaid: 'Partially Paid',
        paid: 'Paid',
        disputed: 'Disputed',
        failed: 'Failed',
        refunded: 'Refunded',
        partiallyRefunded: 'Partially refunded',
    },

    /** Per-shipment delivery status, as reported by the delivery agency. */
    deliveryStatus: {
        pending: 'Pending',
        assigned: 'Assigned',
        pickedUp: 'Picked Up',
        inTransit: 'In Transit',
        agentDelivered: 'Delivered by Agent',
        delivered: 'Delivered',
        failed: 'Failed',
        returned: 'Returned',
        rejected: 'Rejected',
        pendingAgencyReassignment: 'Needs Reassignment',
    },

    paymentMethod: {
        online: 'Online',
        cashOnDelivery: 'Cash on Delivery',
        /** Space is tight in the mobile header, so the abbreviation is used there. */
        cashOnDeliveryShort: 'COD',
    },

    /** 2026-11-01 — paid part online, part in cash at delivery. See `partialPaymentSentence`. */
    partialPayment: {
        split: '{{paid}} paid online, {{balance}} collected in cash at delivery.',
        /** The order was cancelled or came back: there will be no cash to collect. */
        paidOnlineOnly: '{{paid}} paid online.',
        dueShort: 'Don’t prepare yet: the online part isn’t paid.',
        dueTitle: 'Don’t prepare this order yet',
        dueBody: 'The customer still has to pay the online part. Until then this order can’t be sent to a delivery agency. You’ll get a notification when it’s paid.',
    },

    orderType: {
        physical: 'Physical',
        digital: 'Digital',
    },

    /** The moves a vendor can make from the current status. */
    statusActions: {
        pending: 'Mark as Pending',
        processing: 'Mark as Processing',
        cancelled: 'Cancel Order',
    },

    bulk: {
        selected: plural({ one: '{{count}} order selected', other: '{{count}} orders selected' }),
        noCommonAction: 'No common action available for this selection.',
        clearSelection: 'Clear selection',
        actionsLabel: 'Bulk actions',
        dispatch: 'Dispatch',
        overLimit: 'Select up to {{max}} orders to act in bulk',
        statusUpdated: plural({ one: '{{count}} order updated', other: '{{count}} orders updated' }),
        dispatched: plural({ one: '{{count}} order dispatched', other: '{{count}} orders dispatched' }),
        /** All failures shared one code, so the reason is worth naming. */
        failedWithReason: plural({
            one: "{{count}} order failed: {{reason}}",
            other: "{{count}} orders failed: {{reason}}",
        }),
        /** Mixed codes — no single reason to give, so point at the rows. */
        failedMixed: plural({
            one: "{{count}} order couldn't be updated — see it for details.",
            other: "{{count}} orders couldn't be updated — see each order for details.",
        }),
    },

    /** The Orders list page: its own toolbar, filter sheet and table. */
    /** The Export button: every order matching the current filters, as a spreadsheet. */
    export: {
        exporting: 'Exporting…',
        done: plural({ one: '{{count}} order exported', other: '{{count}} orders exported' }),
        empty: 'No orders to export with these filters.',
        failed: 'Could not export the orders. Try again.',
        fileName: 'orders',
        columns: {
            orderNumber: 'Order number',
            date: 'Date',
            customer: 'Customer',
            email: 'Email',
            type: 'Type',
            status: 'Status',
            paymentStatus: 'Payment status',
            paymentMethod: 'Payment method',
            paidOnline: 'Paid online',
            cashAtDelivery: 'Cash at delivery',
            items: 'Items',
            subtotal: 'Subtotal',
            shipping: 'Delivery',
            tax: 'Tax',
            total: 'Total',
            currency: 'Currency',
        },
    },

    /** The printed order sheet's item table. */
    print: {
        product: 'Product',
        quantity: 'Qty',
        unitPrice: 'Unit price',
        amount: 'Amount',
    },

    list: {
        export: 'Export',
        unknownCustomer: 'Unknown customer',
        createOrder: 'Create Order',
        createOrderLabel: 'Create order',
        orderActions: 'Order actions',
        selectAll: 'Select all',
        detailsTitle: 'Order Details',
        noStatusChanges: 'No further status changes available.',
        frozenAction: 'Frozen — payment disputed',
        frozenNotice: 'Payment under dispute — this order is frozen until it settles.',
        showing: 'Showing {{shown}} of {{items}}',
        showingCount: 'Showing {{items}}',

        filters: {
            title: 'Filter orders',
            apply: 'Show orders',
            // `q` matches the order number ONLY — not customer name or email.
            // A generic "Search orders" invited names and returned nothing.
            searchPlaceholder: 'Search by order number…',
            open: 'Filter orders',
            orderStatus: 'Order status',
            paymentStatus: 'Payment status',
            paymentMethod: 'Payment method',
            orderType: 'Order type',
            orderDate: 'Order date',
            anyStatus: 'Any status',
            any: 'Any',
            chipStatus: 'Status: {{value}}',
            chipPayment: 'Payment: {{value}}',
            chipMethod: 'Method: {{value}}',
            chipType: 'Type: {{value}}',
            chipDate: 'Date: {{value}}',
            chipCustomer: 'Customer: {{value}}',
        },

        bulkCancelDialog: {
            title: plural({ one: 'Cancel {{count}} Order?', other: 'Cancel {{count}} Orders?' }),
            body: plural({
                one: 'Are you sure you want to cancel <0>{{count}} selected order</0>? This action cannot be undone and will notify the customer.',
                other: 'Are you sure you want to cancel <0>{{count}} selected orders</0>? This action cannot be undone and will notify each customer.',
            }),
            keep: 'Keep Orders',
            confirm: plural({ one: 'Yes, Cancel {{count}} Order', other: 'Yes, Cancel {{count}} Orders' }),
            /**
             * Some selected orders are paid (FRONTEND-CHANGELOG-earnings-hold-and-pauses § 3,
             * fees from FRONTEND-CHANGELOG-refund-fees, 2026-10-22).
             */
            paidNotice: plural({
                one: '{{count}} selected order has already been paid. Cancelling it will not refund the customer automatically: our team will arrange the refund, and your earnings for this order will be paused until it is resolved. The customer will be refunded in full. The payment and transfer fees (about 4%) are charged to you.',
                other: '{{count}} selected orders have already been paid. Cancelling them will not refund the customers automatically: our team will arrange the refunds, and your earnings for these orders will be paused until each is resolved. Each customer will be refunded in full. The payment and transfer fees (about 4%) are charged to you.',
            }),
            /** Some selected orders are on another page, so whether they are paid is unknown. */
            paidNoticeUnknown:
                'If any of these orders has already been paid, cancelling it will not refund the customer automatically: our team will arrange the refund, and your earnings for that order will be paused until it is resolved. The customer will be refunded in full. The payment and transfer fees (about 4%) are charged to you.',
        },
    },

    actions: {
        viewDetails: 'View details',
        markAsShipped: 'Mark as shipped',
        markAsDelivered: 'Mark as delivered',
        cancelOrder: 'Cancel order',
        refund: 'Refund',
        reassignAgency: 'Reassign agency',
        printInvoice: 'Print invoice',
        contactCustomer: 'Contact customer',
        updateStatus: 'Update Status',
        dispatchToAgency: 'Dispatch to Agency',
    },

    detail: {
        title: 'Order {{number}}',
        itemCount: plural({ one: '{{count}} item', other: '{{count}} items' }),
        placedOn: 'Placed on {{date}}',
        noFurtherActions: 'Order {{status}} — no further actions',

        tabs: {
            details: 'Details',
            items: 'Items',
            itemsWithCount: 'Items ({{count}})',
            timeline: 'Timeline',
            payment: 'Payment',
            access: 'Access',
            accessWithCount: 'Access ({{count}})',
        },

        customer: {
            title: 'Customer',
            infoTitle: 'Customer Info',
            /** "this vendor" because a platform-wide count would mislead. */
            orderCount: 'Orders (this vendor)',
            totalSpent: 'Spent (this vendor)',
            totalSpentLong: 'Total Spent',
            addToCustomers: 'Add to Customers',
        },

        shipping: {
            addressTitle: 'Shipping Address',
            noAddress: 'No address on file',
            deliveryMethodTitle: 'Delivery Method',
            digitalDelivery: 'Digital Delivery',
            digitalDeliveryNote: "Download links and credentials will be sent to the customer's registered email.",
            digitalDeliveryNoteShort: "Download links sent to customer's email",
            shipmentsTitle: 'Shipments',
            shipmentsTitleWithCount: 'Shipments ({{count}} agencies)',
            agency: 'Agency',
            noAgency: 'No agency assigned',
            assignedAgent: 'Assigned Agent',
            agent: 'Agent: {{name}}',
            tracking: 'Tracking: {{number}}',
            deliveryTimeline: 'Delivery Timeline',
        },

        summary: {
            title: 'Order Summary',
            subtotal: 'Subtotal',
            tax: 'Tax',
            shipping: 'Shipping',
            free: 'Free',
            discount: 'Discount',
            total: 'Total',
        },

        items: {
            sku: 'SKU: {{sku}}',
            qty: 'Qty: {{count}}',
            /** Unit price, e.g. "FCFA 4,500 each". */
            unitPrice: '{{price}} each',
            /** How the line was priced. Same words as the "Price type" column of the account statement. */
            priceSource: {
                repeat: 'Returning-customer price',
                negotiated: 'Bargained',
                repeatHintLabel: 'About the returning-customer price',
                repeatHint:
                    'This customer bought this item from you in the last 14 days and got the price they paid then. It is never below your minimum price, and the bargain fee applies as on any sale above your minimum.',
                earlierOrder: 'Earlier order',
            },
        },

        timeline: {
            empty: 'No timeline events yet',
            loadingNote: 'Loading note…',
            addNote: 'Add Internal Note',
            notePlaceholder: 'Add a note visible only to you…',
            noteAdded: 'Note added',
            /** Actor on the optimistic entry added right after the vendor posts a note. */
            you: 'You',
        },

        payment: {
            title: 'Payment Information',
            status: 'Payment Status',
            statusShort: 'Status',
            method: 'Payment Method',
            orderType: 'Order Type',
            currency: 'Currency',
            placedAt: 'Placed At',
            /** Shown in place of the Refund action when the server says no. `reason` is a customers.refundReason.* sentence. */
            refundUnavailable: 'Refund unavailable — {{reason}}',
        },

        dispute: {
            bannerTitle: 'Payment under dispute — order frozen',
            bannerBody: "A chargeback is open on this order, so its status can't be changed until it settles.",
            bannerDisputedOn: 'Disputed on {{date}}.',
            bannerResolution: 'Resolution is automatic — no action is needed from you.',
            paymentTitle: 'Payment disputed',
            paymentBody: 'The customer opened a chargeback. The order is frozen until Stripe resolves it; if the dispute is lost the payment is refunded and the order is returned/cancelled.',
            paymentBodyOn: 'The customer opened a chargeback on {{date}}. The order is frozen until Stripe resolves it; if the dispute is lost the payment is refunded and the order is returned/cancelled.',
            paymentShortTitle: 'Payment disputed.',
            paymentShortBody: 'The order is frozen until Stripe resolves the chargeback — no action needed.',
            footerFrozen: 'Payment disputed — order frozen',
        },

        entitlements: {
            intro: 'Manage customer access to digital products. Revoking stops the customer from downloading. Restoring re-enables access (only if not expired).',
            introShort: 'Manage customer access to digital products. Revoke or restore entitlements as needed.',
            revoked: 'Revoked',
            expired: 'Expired',
            active: 'Active',
            revoke: 'Revoke',
            restore: 'Restore',
            downloadsUsed: 'Downloads Used',
            expires: 'Expires',
            lastDownload: 'Last Download',
            revokedAt: 'Revoked At',
            reason: 'Reason',

            revokeTitle: 'Revoke Entitlement',
            restoreTitle: 'Restore Entitlement',
            revokeBody: 'This will immediately stop “{{product}}” from being downloadable by the customer.',
            restoreBody: 'This will restore access to “{{product}}” so the customer can download it again.',
            revokeBodyShort: 'This will immediately stop “{{product}}” from being downloadable.',
            restoreBodyShort: 'This will restore access to “{{product}}”.',
            revokeReasonPlaceholder: 'e.g. Customer requested refund',
            restoreReasonPlaceholder: 'e.g. Issue resolved',
            revokeConfirm: 'Revoke Access',
            restoreConfirm: 'Restore Access',
            revokedToast: 'Entitlement revoked',
            restoredToast: 'Entitlement restored',
        },

        cancelDialog: {
            title: 'Cancel Order?',
            body: 'Are you sure you want to cancel order <0>{{number}}</0>? This action cannot be undone and will notify the customer.',
            bodyShort: 'Are you sure you want to cancel order <0>{{number}}</0>? This action cannot be undone.',
            /**
             * The word the vendor must type to arm the button. Translated — the
             * confirm check reads this same key, so the two never drift apart.
             */
            confirmWord: 'cancel',
            prompt: 'Please type <0>{{word}}</0> to confirm:',
            placeholder: 'Type “{{word}}”',
            keep: 'Keep Order',
            confirm: 'Yes, Cancel Order',
            /**
             * `paymentStatus: 'paid'` — wording from FRONTEND-CHANGELOG-earnings-hold-and-pauses § 3,
             * last two sentences verbatim from FRONTEND-CHANGELOG-refund-fees (2026-10-22). Both stay
             * true: the team still makes the refund, and when it does the seller pays the fees.
             */
            paidNotice:
                'This order has been paid. Cancelling it will not refund the customer automatically: our team will arrange the refund, and your earnings for this order will be paused until it is resolved. The customer will be refunded in full. The payment and transfer fees (about 4%) are charged to you.',
            /** A partial-payment order whose online part was paid — it cancels like a paid one. */
            partialPaidNotice:
                'The customer has paid the online part of this order. Cancelling it will not refund them automatically: our team will arrange the refund, and your earnings for this order will be paused until it is resolved. The customer will be refunded in full. The payment and transfer fees (about 4%) are charged to you.',
        },
    },

    toast: {
        statusUpdated: 'Order status updated',
        markedAs: 'Order marked as {{status}}',
        cancelled: 'Order cancelled',
        refunded: 'Refund issued',
        agencyReassigned: 'Delivery agency reassigned',
        dispatched: 'Order dispatched to the delivery agency',
    },

    errors: {
        loadFailed: "We couldn't load your orders. Please try again.",
        loadDetailFailed: "We couldn't load this order. Please try again.",
        statusUpdateFailed: "We couldn't update the order status. Please try again.",
        cancelFailed: "We couldn't cancel this order. Please try again.",
        refundFailed: "We couldn't issue the refund. Please try again.",
        dispatchFailed: "We couldn't dispatch this order. Please try again.",
        noteFailed: "We couldn't add your note. Please try again.",
    },

    /**
     * Rating a delivery, from the shipment row on either order-detail surface.
     *
     * 🔴 A vendor rates a DELIVERY, never a product and never a customer — so
     * every string here talks about the delivery, and none of them names the
     * agent or the agency as the thing being scored. The backend resolves who
     * carried the shipment and does not tell the author back.
     *
     * The two notices are load-bearing rather than decorative: a comment sends
     * the review to moderation, and nothing can be edited afterwards. Both are
     * stated before the button, because neither can be undone after it.
     */
    review: {
        action: 'Rate delivery',
        reviewed: 'Rated',
        title: 'Rate this delivery',
        subtitleBoth: 'Carried by {{agent}} of {{agency}}.',
        subtitleAgency: 'Carried by {{agency}}.',
        subtitleGeneric: 'Tell us how this delivery went.',
        checking: 'Checking this delivery…',
        checkFailed: "We couldn't check this delivery just now. Please close this and try again.",

        ratingLabel: 'Your rating',
        ratingHelp: 'One to five stars. A rating on its own goes live right away.',
        starsAria: plural({ one: '{{count}} star', other: '{{count}} stars' }),

        addComment: 'Add a comment',
        removeComment: 'Remove comment',
        titleLabel: 'Headline (optional)',
        titlePlaceholder: 'Sum it up in a few words',
        bodyLabel: 'Comment (optional)',
        bodyPlaceholder: 'What went well, or what could have gone better?',

        /** Shown only once something is actually typed — see the dialog. */
        moderationNotice:
            'Comments are checked by a moderator before they appear. Your rating on its own would publish immediately.',
        writeOnceNotice: "Ratings can't be changed or removed once submitted.",

        submit: 'Submit rating',
        submittedPublished: 'Thanks — your rating is live.',
        submittedPending: "Thanks — your review was submitted and will appear once it's been checked.",
        submitFailed: "We couldn't submit your rating. Please try again.",

        /** Why the form isn't being offered. One sentence per eligibility reason. */
        blocked: {
            notDelivered: "This delivery isn't complete yet. You can rate it once it's been delivered.",
            noAgent: 'This delivery has no agent assigned, so there is nobody to rate.',
            notAllowed: "That isn't something you can rate.",
            alreadyReviewed: "You've already rated this delivery.",
            generic: "This delivery can't be rated.",
        },
    },

    /**
     * Order-timeline event lines. `services/orders.service.ts` maps each
     * `eventType` to one of these keys and the detail sheets resolve it, so the
     * timeline follows a language switch without refetching the order.
     */
    timeline: {
        orderCreated: 'Order was placed',
        paymentUpdated: 'Payment status updated',
        agencyAssigned: 'Delivery agency assigned',
        noteAdded: 'Internal note added',
        entitlementRevoked: 'Digital entitlement revoked',
        entitlementRestored: 'Digital entitlement restored',
        systemAction: 'Automated system action',
        fulfillmentChanged: 'Fulfillment status changed from “{{from}}” to “{{to}}”',
        /** Actor shown when the backend attributes an event to no one. */
        systemActor: 'System',
    },

    /** Cash-on-delivery limits on dispatch (2026-10-02). Copy is chosen by `kind`. */
    codLimit: {
        title: {
            agency_limit: 'This agency is at its cash-on-delivery limit',
            vendor_terms: 'Your own COD terms cap this agency',
            /** 2026-10-10 — not a cap: the agency is barred from cash on delivery. No reason is ever given. */
            agency_restricted: 'This agency cannot take cash-on-delivery shipments at the moment',
            unknown: 'This hand-off is over a cash-on-delivery limit',
        },
        restrictedBody: 'Nothing was dispatched. Choose another agency for these items.',
        body: 'The agency already holds {{current}}. This order adds {{added}}, which would take it past {{limit}}.',
        bodyMove: 'That agency already holds {{current}}. This item adds {{added}}, which would take it past {{limit}}.',
        forceNote: "We'll note that you dispatched over the limit.",
        forceNoteMove: "We'll note that you moved it over the limit.",
        dispatchAnyway: 'Dispatch anyway',
        moveAnyway: 'Move anyway',
        chooseAnotherAgency: 'Choose another agency',
        changeAgency: 'Change agency',
        openCodTerms: 'Change my COD terms',
        heldBadge: 'Held — COD limit',
        hold: {
            agency_limit: 'Not sent to the agency: it is at its cash-on-delivery limit.',
            vendor_terms: 'Not sent to the agency: your own COD terms cap this agency.',
            agency_restricted: 'This agency cannot take cash-on-delivery shipments at the moment. Choose another agency.',
            unknown: 'Not sent to the agency: it would go over a cash-on-delivery limit.',
        },
        holdNumbers: 'The agency holds {{current}}, this parcel adds {{added}}, the limit is {{limit}}.',
        holdNoRetry: 'It is not retried on its own. Dispatch it when you are ready.',
        forced: 'Dispatched over the COD limit on {{date}}',
        bulkFailed: plural({
            one: '{{count}} order is over a cash-on-delivery limit and was not dispatched.',
            other: '{{count}} orders are over a cash-on-delivery limit and were not dispatched.',
        }),
        bulkRetry: plural({ one: 'Dispatch it anyway', other: 'Dispatch these {{count}} anyway' }),
        bulkRestrictedTitle: plural({
            one: '{{count}} order was not dispatched',
            other: '{{count}} orders were not dispatched',
        }),
        bulkRestricted: plural({
            one: 'Its agency cannot take cash-on-delivery shipments at the moment. Open it and choose another agency.',
            other: 'Their agency cannot take cash-on-delivery shipments at the moment. Open each one and choose another agency.',
        }),
    },

    /** Who paid delivery and what it cost you (2026-10-04) — every figure is the API's. */
    deliveryMoney: {
        customerPaidLabel: 'Customer paid delivery',
        cashToRider: 'In cash to the rider',
        freeForCustomer: 'Free',
        youPay: 'Free delivery — you pay {{amount}}',
        youPayUnpriced: 'Free delivery — you pay the delivery fee',
        youPayPart: 'You also pay {{amount}} of the delivery',
        reason: {
            shop_threshold_met: 'The customer reached your free-delivery amount.',
            threshold_not_met: 'Below your free-delivery amount, so the customer paid.',
            cap_fallback: 'Too small an order to carry the delivery fee, so the customer paid it.',
        },
        shipmentFee: 'Delivery fee {{amount}}',
        shipmentCustomer: 'paid by the customer',
        shipmentYou: 'paid by you',
        shipmentSplit: 'customer paid {{customer}}, you pay {{you}}',
        tagFree: 'Free delivery',
        tagCustomer: 'Customer paid delivery',
    },

    /** Delivery-fee changes an agency asks the vendor to approve (2026-10-02), or the vendor proposes to the agency (2026-10-14). */
    feeProposals: {
        title: 'Delivery fee changes',
        fromAgency: 'From {{agency}}',
        fromAgent: 'From an agent of {{agency}}',
        fromChangeAgency: 'You moved this parcel to {{agency}}',
        fromCombined: 'Combined delivery price from {{agency}}',
        fromYou: 'You proposed to {{agency}}',
        fromCustomer: 'The customer proposed to {{agency}}',
        unknownAgency: 'the delivery agency',
        blocksPickup: 'The parcel can’t be picked up until you answer.',
        blocksPickupCustomer: 'The parcel can’t be picked up until the customer answers.',
        blocksPickupAgency: 'Waiting for {{agency}}. The parcel isn’t picked up until it answers.',
        customerAnswers: 'The customer pays delivery on this parcel, so they answer this change.',
        changeAgencyExplainer: 'The new company costs more. The customer is asked to pay the difference. If they decline, you pay it.',
        changedHighlight: 'The agency changed this fee. Check the new amount.',
        edits: plural({ one: 'Changed {{count}} time', other: 'Changed {{count}} times' }),
        status: {
            pending: 'Waiting for you',
            waitingCustomer: 'Waiting for the customer',
            waitingCustomerPayment: 'Waiting for the customer to pay',
            waitingAgency: 'Waiting for the agency',
            acceptedByAgency: 'Accepted',
            declinedByAgency: 'Declined',
            coveredByYou: 'You paid the difference',
            customerDeclined: 'Customer declined — you pay the difference',
            approved: 'Approved',
            rejected: 'Rejected',
            withdrawn: 'Withdrawn',
            unknown: 'Closed',
        },
        withdrawn: {
            shipment_declined: 'Withdrawn — the agency declined the delivery',
            agent_detached: 'Withdrawn — the agent left the job',
            other: 'Withdrawn',
        },
        rejectionNote: 'Your note: {{note}}',
        customerNote: 'Customer’s note: {{note}}',
        agencyNote: 'Note from {{agency}}: {{note}}',
        acceptedBy: 'Accepted by {{agency}} on {{date}}',
        acceptedByAgent: 'Accepted by an agent of {{agency}} on {{date}}',
        youPayMore: 'You pay {{amount}} more for delivery on this order.',
        answeredOn: 'Answered on {{date}}',
        earnings: 'Your earnings on this order: {{before}} → {{after}}',
        approve: 'Approve',
        reject: 'Reject',
        cover: 'Cover the difference',
        propose: 'Propose a delivery fee',
        edit: 'Edit',
        withdraw: 'Withdraw',
        form: {
            title: 'Propose a delivery fee',
            editTitle: 'Edit your proposal',
            body: '{{agency}} accepts or declines. The parcel isn’t picked up until it answers.',
            currentFee: 'Current fee:',
            amountLabel: 'New fee',
            amountRequired: 'Enter the fee you propose.',
            sameFee: 'That is already the delivery fee.',
            reasonLabel: 'Reason',
            reasonPlaceholder: 'Why the fee should change',
            reasonTooShort: 'Write at least {{min}} characters.',
            send: 'Send proposal',
            save: 'Save',
            changedElsewhere: 'Your proposal was changed somewhere else. Check it and try again.',
        },
        withdrawDialog: {
            title: 'Withdraw your proposal?',
            body: 'The fee stays at {{fee}} and the parcel can be picked up.',
        },
        coverDialog: {
            title: 'Pay the difference yourself?',
            body: 'The new delivery company is paid its price and the customer pays nothing more. The difference comes out of your earnings on this order.',
        },
        approveDialog: {
            title: 'Approve the new delivery fee?',
            earningsDown: 'Your earnings on this order go down by {{amount}}.',
            earningsUp: 'Your earnings on this order go up by {{amount}}.',
            onlineNote: 'The order is already paid, so your held earnings change right away.',
            codNote: 'This is cash on delivery, so the new fee applies when the cash is collected.',
        },
        rejectDialog: {
            title: 'Keep the original fee?',
            body: 'The agency may propose once more, or decline this delivery.',
            noteLabel: 'Note for the agency (optional)',
            notePlaceholder: 'Why you are keeping the original fee',
        },
        toast: {
            approved: 'New delivery fee approved',
            rejected: 'Fee change rejected',
            covered: 'You cover the delivery difference',
            proposed: 'Proposal sent to the agency',
            edited: 'Proposal updated',
            withdrawn: 'Proposal withdrawn',
        },
        banner: plural({
            one: '{{count}} fee change waiting for you',
            other: '{{count}} fee changes waiting for you',
        }),
        bannerAction: 'Open',
        rowBadge: 'Fee change',
    },
    /** Team accounts (2026-11-27): an order collected from several places, one part each. */
    parts: {
        title: 'Locations',
        online: 'Online & services',
        placeGone: 'A place that no longer exists',
        yours: 'your part',
        status: {
            pending: 'Waiting for this location',
            confirmed: 'Confirmed',
            cannotFulfil: 'Can’t send its part',
        },
        confirmAction: 'Confirm my part',
        declineAction: 'Can’t send',
        declineTitle: 'Can’t send this part?',
        declineBody:
            'Say why {{place}} can’t send its part. The order stays as it is until someone who covers every location decides.',
        /** A part the payment confirmed, on an order being prepared (2026-12-24). Marking it moves no money. */
        declineBodyPaid:
            'Say why {{place}} can’t send its part. The customer has already paid, and nothing is refunded by this. Someone who covers every location then decides what happens next.',
        reasonLabel: 'Reason',
        reasonPlaceholder: 'For example: out of stock here',
        reasonRequired: 'Say why this part can’t be sent.',
        declineSubmit: 'Send',
        confirmedMine: 'Your part is confirmed',
        confirmedAll: 'Every location has confirmed. The order is now being prepared.',
        declined: 'Marked as can’t send',
        alreadyDecided: 'This part is already decided.',
        gone: 'This part is no longer yours to answer. Here is the latest.',
        answerFailed: 'We could not save your answer. Please try again.',
        notAllYours:
            'You answer only for your own locations. Confirming, cancelling or refunding the whole order is done by someone who covers every location, such as the owner or a manager.',
        blockedOwner:
            'A location can’t send its part. You can confirm the whole order, change the delivery agency, or cancel it.',
        /** Same, on a paid order already being prepared: nothing to confirm, and the money has not moved. */
        blockedOwnerPaid:
            'A location can’t send its part. The customer has already paid. You can refund that part, change the delivery agency, or cancel the order.',
        wholeOrderOnly: 'Needs every location of this order',
        rowBlocked: 'A location can’t send',
        rowProgress: '{{done}}/{{total}} locations confirmed',
    },
} as const;

export default orders;
