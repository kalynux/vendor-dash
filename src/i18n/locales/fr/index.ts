/**
 * Le catalogue français.
 *
 * Structurellement identique à l'anglais — `DeepPartial<Messages>` le vérifie à
 * la compilation, si bien qu'une clé mal orthographiée est une erreur de build,
 * tandis qu'une clé simplement absente retombe sur l'anglais au lieu d'afficher
 * un chemin de clé à l'écran.
 */

import type { DeepPartial } from '../../types';
import type { Messages } from '../../catalogs';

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

export const fr: DeepPartial<Messages> = {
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
};

export default fr;
