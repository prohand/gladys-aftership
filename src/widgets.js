// -----------------------------------------------------------------------------
// Dashboard widgets (manifest `widgets`, Gladys 5.1+).
//
// `shipments`: the shipments on their way, the most urgent first (out for
// delivery, waiting at a pickup point, failed attempt...), with two live
// counters and a refresh button. The content is declarative (core
// vocabulary): the core renders it with its theme and picks the language of
// every multi-language text.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { account, FEATURE, statusFeatureKey } from './devices/account.js';
import { errorMessage } from './tracker.js';
import { DELIVERED, displayName, statusKeyOf, statusOf } from './trackings.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const SHIPMENTS_WIDGET = 'shipments';

// Keys of the `button` actions the content declares.
export const SHIPMENTS_ACTIONS = { REFRESH: 'refresh' };

// A `list` card-list shows 8 rows at most.
const MAX_ROWS = 8;

// Display order: what needs the user's attention first.
const PRIORITY = [
  'out_for_delivery',
  'available_for_pickup',
  'attempt_fail',
  'exception',
  'in_transit',
  'info_received',
  'pending',
  'expired',
  'delivered',
];

const TEXT = {
  noKey: {
    en: 'Enter your AfterShip API key in the integration configuration.',
    fr: "Saisissez votre clé d'API AfterShip dans la configuration de l'intégration.",
    de: 'Geben Sie Ihren AfterShip-API-Schlüssel in der Konfiguration der Integration ein.',
    es: 'Introduzca su clave de API de AfterShip en la configuración de la integración.',
  },
  empty: {
    en: 'No shipment on its way.',
    fr: 'Aucun colis en route.',
    de: 'Keine Sendung unterwegs.',
    es: 'Ningún envío en camino.',
  },
  notDelivered: {
    en: 'Not delivered',
    fr: 'Non livrés',
    de: 'Nicht zugestellt',
    es: 'Sin entregar',
  },
  outForDelivery: {
    en: 'Out for delivery',
    fr: 'En livraison',
    de: 'In Zustellung',
    es: 'En reparto',
  },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  refreshed: {
    en: 'Shipments refreshed.',
    fr: 'Envois actualisés.',
    de: 'Sendungen aktualisiert.',
    es: 'Envíos actualizados.',
  },
  track: {
    en: 'Track the shipment',
    fr: "Suivre l'envoi",
    de: 'Sendung verfolgen',
    es: 'Seguir el envío',
  },
  expected: { en: 'Expected', fr: 'Prévu', de: 'Erwartet', es: 'Previsto' },
};

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function isoDate(value) {
  const time = Date.parse(value ?? '');
  return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

function sortShipments(trackings) {
  const rank = (tracking) => PRIORITY.indexOf(statusKeyOf(tracking.tag));
  const time = (tracking) =>
    Date.parse(tracking.expected_delivery ?? tracking.checkpoint?.time ?? '') || Infinity;
  return [...trackings].sort((a, b) => rank(a) - rank(b) || time(a) - time(b));
}

function cardOf(tracking) {
  const status = statusOf(statusKeyOf(tracking.tag));
  const courier = tracking.slug ? tracking.slug.toUpperCase() : null;
  const subtitle = [courier, tracking.message].filter(Boolean).join(' · ');
  // One text per language: only the "Expected" label differs.
  const description = Object.fromEntries(
    Object.entries(TEXT.expected).map(([lang, expected]) => [
      lang,
      truncate(
        [
          tracking.message,
          tracking.checkpoint?.location,
          tracking.expected_delivery ? `${expected}: ${tracking.expected_delivery}` : null,
          tracking.tracking_number,
        ]
          .filter(Boolean)
          .join('\n'),
        2000,
      ),
    ]),
  );
  const item = {
    title: truncate(displayName(tracking), 60),
    badge: { text: status.label, color: status.color },
  };
  if (subtitle) item.subtitle = truncate(subtitle, 60);
  const date =
    status.key === DELIVERED
      ? isoDate(tracking.checkpoint?.time ?? tracking.updated_at)
      : isoDate(tracking.expected_delivery ?? tracking.checkpoint?.time);
  if (date) item.date = date;
  item.description = description;
  if (tracking.link?.startsWith('https://')) {
    item.links = [{ url: tracking.link, label: TEXT.track }];
  }
  return item;
}

const refreshButton = {
  type: 'button',
  label: TEXT.refresh,
  icon: 'refresh-cw',
  style: 'secondary',
  action: { key: SHIPMENTS_ACTIONS.REFRESH },
};

export const WIDGETS = {
  [SHIPMENTS_WIDGET]: {
    async get(gladys, { settings = {}, config, tracker }) {
      logger.debug(`onWidgetGet <- ${SHIPMENTS_WIDGET}`);
      if (!config.api_key) {
        return { ttl_seconds: 300, components: [{ type: 'text', text: TEXT.noKey }] };
      }
      if (tracker.trackings === null) {
        try {
          await tracker.refresh(gladys, config);
        } catch (err) {
          logger.warn(`Widget refresh failed: ${err.message}`);
          return {
            ttl_seconds: 60,
            components: [{ type: 'text', text: errorMessage(err) }, refreshButton],
          };
        }
      }
      const shown = sortShipments(
        tracker.trackings.filter(
          (tracking) => settings.show_delivered === true || statusKeyOf(tracking.tag) !== DELIVERED,
        ),
      ).slice(0, MAX_ROWS);
      return {
        // Every refresh nudges the widget (index.js): the TTL is a safety net.
        ttl_seconds: 900,
        components: [
          // Live tiles: they follow the published states, no nudge needed.
          {
            type: 'value',
            label: TEXT.notDelivered,
            icon: 'package',
            device_feature: account.featureExternalId(gladys, FEATURE.NOT_DELIVERED),
          },
          {
            type: 'value',
            label: TEXT.outForDelivery,
            icon: 'truck',
            device_feature: account.featureExternalId(gladys, statusFeatureKey('out_for_delivery')),
          },
          shown.length > 0
            ? { type: 'card-list', display: 'list', items: shown.map(cardOf) }
            : { type: 'text', text: TEXT.empty },
          refreshButton,
        ],
      };
    },

    async action(gladys, { actionKey, config, tracker }) {
      logger.info(`onWidgetAction <- ${SHIPMENTS_WIDGET}.${actionKey}`);
      if (actionKey === SHIPMENTS_ACTIONS.REFRESH) {
        if (!config.api_key) return TEXT.noKey;
        await tracker.refresh(gladys, config);
        return TEXT.refreshed;
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget now. Fire-and-forget,
 * rate-limited core-side (1 per 10 s per widget), dropped while disconnected.
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
