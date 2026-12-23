/**
 * The English catalog — the schema for every other language.
 *
 * One module per feature so a namespace stays reviewable and two people can
 * work on different screens without colliding. The top-level key here is what
 * `t()` calls are prefixed with: `t('orders.title')` lives in `orders.ts`.
 *
 * Adding a namespace: create the module, add it below, and every `t()` call
 * site gets the new keys with autocomplete immediately.
 */

import auth from './auth';
import common from './common';
import errors from './errors';
import nav from './nav';
import onboarding from './onboarding';
import overview from './overview';
import orders from './orders';
import products from './products';
import inventory from './inventory';
import services from './services';
import customers from './customers';
import analytics from './analytics';
import media from './media';
import tickets from './tickets';
import notifications from './notifications';
import transactions from './transactions';
import payments from './payments';
import billing from './billing';
import settings from './settings';
import account from './account';
import agency from './agency';
import aiCopy from './aiCopy';
import referrals from './referrals';
import listings from './listings';
import assistantAlerts from './assistantAlerts';
import team from './team';
import teamSeat from './teamSeat';

export const en = {
    auth,
    common,
    errors,
    nav,
    onboarding,
    overview,
    orders,
    products,
    inventory,
    services,
    customers,
    analytics,
    media,
    tickets,
    notifications,
    transactions,
    payments,
    billing,
    settings,
    account,
    agency,
    aiCopy,
    referrals,
    listings,
    assistantAlerts,
    team,
    teamSeat,
} as const;

export default en;
