// -----------------------------------------------------------------------------
// Shipment statuses and the pure logic built on them: counts per status
// (the device states) and the changes between two refreshes (the scene
// events). No network, no Gladys: everything here is tested directly.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';

// One entry per AfterShip tag. `key` is the stable identifier the integration
// exposes (feature keys, scene filter options, event data): never rename one.
// Labels stay within 16 characters, the widget badge limit.
export const STATUSES = [
  {
    key: 'pending',
    tag: 'Pending',
    color: WIDGET_COLORS.NEUTRAL,
    label: { en: 'Pending', fr: 'En attente', de: 'Ausstehend', es: 'Pendiente' },
  },
  {
    key: 'info_received',
    tag: 'InfoReceived',
    color: WIDGET_COLORS.NEUTRAL,
    label: { en: 'Info received', fr: 'Info reçue', de: 'Info erhalten', es: 'Info recibida' },
  },
  {
    key: 'in_transit',
    tag: 'InTransit',
    color: WIDGET_COLORS.INFO,
    label: { en: 'In transit', fr: 'En transit', de: 'Unterwegs', es: 'En tránsito' },
  },
  {
    key: 'out_for_delivery',
    tag: 'OutForDelivery',
    color: WIDGET_COLORS.PRIMARY,
    label: { en: 'Out for delivery', fr: 'En livraison', de: 'In Zustellung', es: 'En reparto' },
  },
  {
    key: 'available_for_pickup',
    tag: 'AvailableForPickup',
    color: WIDGET_COLORS.WARNING,
    label: { en: 'To pick up', fr: 'À retirer', de: 'Abholbereit', es: 'Para recoger' },
  },
  {
    key: 'attempt_fail',
    tag: 'AttemptFail',
    color: WIDGET_COLORS.WARNING,
    label: {
      en: 'Attempt failed',
      fr: 'Échec livraison',
      de: 'Fehlversuch',
      es: 'Intento fallido',
    },
  },
  {
    key: 'exception',
    tag: 'Exception',
    color: WIDGET_COLORS.DANGER,
    label: { en: 'Exception', fr: 'Incident', de: 'Problem', es: 'Incidencia' },
  },
  {
    key: 'expired',
    tag: 'Expired',
    color: WIDGET_COLORS.DANGER,
    label: { en: 'Expired', fr: 'Expiré', de: 'Abgelaufen', es: 'Caducado' },
  },
  {
    key: 'delivered',
    tag: 'Delivered',
    color: WIDGET_COLORS.SUCCESS,
    label: { en: 'Delivered', fr: 'Livré', de: 'Zugestellt', es: 'Entregado' },
  },
];

const BY_TAG = new Map(STATUSES.map((status) => [status.tag.toLowerCase(), status]));
const BY_KEY = new Map(STATUSES.map((status) => [status.key, status]));

export const DELIVERED = 'delivered';

/** Status key of an AfterShip tag; an unknown tag counts as pending. */
export function statusKeyOf(tag) {
  return BY_TAG.get(String(tag ?? '').toLowerCase())?.key ?? 'pending';
}

export function statusOf(key) {
  return BY_KEY.get(key) ?? BY_KEY.get('pending');
}

/**
 * Counts per status key, plus `not_delivered` (the state of the Home
 * Assistant sensor: every shipment not in the Delivered status).
 */
export function summarize(trackings) {
  const counts = Object.fromEntries(STATUSES.map((status) => [status.key, 0]));
  for (const tracking of trackings) {
    counts[statusKeyOf(tracking.tag)] += 1;
  }
  return { ...counts, not_delivered: trackings.length - counts[DELIVERED] };
}

/** Display name of a shipment: its title, or its tracking number. */
export function displayName(tracking) {
  return tracking.title ?? tracking.tracking_number;
}

/** One-line summary of the most recently updated shipment, for the text feature. */
export function latestUpdate(trackings) {
  const latest = [...trackings]
    .filter((tracking) => tracking.checkpoint?.time || tracking.updated_at)
    .sort((a, b) => timeOf(b) - timeOf(a))[0];
  if (!latest) {
    return '';
  }
  const status = statusOf(statusKeyOf(latest.tag)).label.en;
  const message = latest.message ? ` - ${latest.message}` : '';
  return `${displayName(latest)}: ${status}${message}`.slice(0, 255);
}

function timeOf(tracking) {
  const time = Date.parse(tracking.checkpoint?.time ?? tracking.updated_at ?? '');
  return Number.isNaN(time) ? 0 : time;
}

/**
 * What the integration remembers of a shipment between two refreshes (and
 * across restarts, see src/store.js): its status and its last checkpoint.
 */
export function snapshotOf(trackings) {
  return Object.fromEntries(
    trackings.map((tracking) => [
      tracking.id,
      { status: statusKeyOf(tracking.tag), checkpoint: tracking.checkpoint?.id ?? null },
    ]),
  );
}

/**
 * Changes since the previous snapshot. A shipment the previous snapshot does
 * not know (first refresh, shipment just added) is a baseline, not a change:
 * firing for it would replay the whole account at every start, and turn an
 * `add_tracking` action into an event.
 * @returns {{ statusChanges: object[], newCheckpoints: object[] }}
 */
export function diffTrackings(previous, trackings) {
  const statusChanges = [];
  const newCheckpoints = [];
  if (!previous) {
    return { statusChanges, newCheckpoints };
  }
  for (const tracking of trackings) {
    const before = previous[tracking.id];
    if (!before) continue;
    const status = statusKeyOf(tracking.tag);
    if (before.status !== status) {
      statusChanges.push({ tracking, status, previous_status: before.status });
    }
    const checkpoint = tracking.checkpoint?.id ?? null;
    if (checkpoint && checkpoint !== before.checkpoint) {
      newCheckpoints.push({ tracking, status });
    }
  }
  return { statusChanges, newCheckpoints };
}
