// -----------------------------------------------------------------------------
// The shipment tracker: one refresh reads the AfterShip account, publishes
// the account device states, fires the scene events of what changed since the
// previous refresh, and keeps the list for the dashboard widget.
//
// Written once, reached from every surface: the device poll, the manifest
// actions (Configuration screen), the scene actions and the widget.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import {
  AfterShipError,
  META_CODES,
  createAfterShipClient,
  normalizeTracking,
} from './aftership.js';
import { accountStates } from './devices/account.js';
import { createMemoryStore } from './store.js';
import {
  diffTrackings,
  displayName,
  latestUpdate,
  snapshotOf,
  statusOf,
  summarize,
} from './trackings.js';

const logger = createLogger({ name: 'tracker' });

// Scene trigger keys, as declared in the manifest `scene_triggers`.
export const SCENE_TRIGGERS = {
  STATUS_CHANGED: 'shipment_status_changed',
  NEW_CHECKPOINT: 'shipment_checkpoint_added',
};

// An unchanged counter is re-sent every 30 minutes, so it stays recently
// dated in Gladys without re-sending every value at every refresh.
const STATE_HEARTBEAT_MS = 30 * 60 * 1000;

/** The message shown in the Configuration screen for a failed refresh. */
export function errorMessage(err) {
  if (err instanceof AfterShipError && err.isAuthError) {
    return {
      en: 'AfterShip refused the API key, or the plan has no access to the Tracking API.',
      fr: "AfterShip refuse la clé d'API, ou l'abonnement n'inclut pas l'API Tracking.",
      de: 'AfterShip lehnt den API-Schlüssel ab oder der Tarif enthält die Tracking-API nicht.',
      es: 'AfterShip rechaza la clave de API, o el plan no incluye la API de Tracking.',
    };
  }
  return {
    en: 'AfterShip is unreachable, the next refresh will retry.',
    fr: 'AfterShip est injoignable, le prochain rafraîchissement réessaiera.',
    de: 'AfterShip ist nicht erreichbar, die nächste Aktualisierung versucht es erneut.',
    es: 'AfterShip no responde, la próxima actualización lo reintentará.',
  };
}

const MISSING_KEY_MESSAGE = {
  en: 'Enter your AfterShip API key in the configuration.',
  fr: "Saisissez votre clé d'API AfterShip dans la configuration.",
  de: 'Geben Sie Ihren AfterShip-API-Schlüssel in der Konfiguration ein.',
  es: 'Introduzca su clave de API de AfterShip en la configuración.',
};

// Scene event data: flat, primitives only, the keys the triggers declare.
function eventData(tracking, status) {
  return {
    tracking_number: tracking.tracking_number,
    slug: tracking.slug,
    title: displayName(tracking),
    status,
    status_label: statusOf(status).label.en,
    message: tracking.message?.slice(0, 1000) ?? null,
    expected_delivery: tracking.expected_delivery,
    link: tracking.link,
  };
}

/**
 * @param {{ fetch?: typeof fetch, store?: ReturnType<import('./store.js').createMemoryStore>,
 *   onRefreshed?: (gladys: object) => void }} options
 */
export function createTracker({
  fetch = globalThis.fetch,
  store = createMemoryStore(),
  onRefreshed,
} = {}) {
  let trackings = null;
  let snapshot; // undefined until loaded from the store, null when none
  let lastRefresh = null;
  let lastError = null;
  let reportedStatus = null;
  let pending = null;

  const client = (config) => createAfterShipClient({ apiKey: config.api_key, fetch });

  // Only a change of the connection status is sent: a refresh every few
  // minutes would otherwise repeat the same request forever.
  async function reportStatus(gladys, connected, message) {
    const key = connected ? 'ok' : message.en;
    if (reportedStatus === key) return;
    reportedStatus = key;
    try {
      await gladys.setConnectionStatus(connected, connected ? undefined : message);
    } catch (err) {
      reportedStatus = null;
      logger.warn(`Could not report the connection status: ${err.message}`);
    }
  }

  async function previousSnapshot() {
    if (snapshot === undefined) {
      snapshot = (await store.load())?.trackings ?? null;
    }
    return snapshot;
  }

  async function fireEvents(gladys, { statusChanges, newCheckpoints }) {
    const events = [
      ...statusChanges.map(({ tracking, status, previous_status }) => [
        SCENE_TRIGGERS.STATUS_CHANGED,
        { ...eventData(tracking, status), previous_status },
      ]),
      ...newCheckpoints.map(({ tracking, status }) => [
        SCENE_TRIGGERS.NEW_CHECKPOINT,
        {
          ...eventData(tracking, status),
          location: tracking.checkpoint.location,
          checkpoint_time: tracking.checkpoint.time,
        },
      ]),
    ];
    for (const [key, data] of events) {
      try {
        await gladys.publishSceneEvent(key, data);
      } catch (err) {
        // One refused event must not hide the others, nor fail the refresh.
        logger.warn(`Scene event ${key} refused: ${err.message}`);
      }
    }
    return events.length;
  }

  async function doRefresh(gladys, config) {
    if (!config.api_key) {
      await reportStatus(gladys, false, MISSING_KEY_MESSAGE);
      return null;
    }
    let raw;
    try {
      raw = await client(config).listTrackings();
    } catch (err) {
      lastError = err;
      await reportStatus(gladys, false, errorMessage(err));
      throw err;
    }
    const list = raw.map(normalizeTracking).filter((tracking) => tracking.id);
    const changes = diffTrackings(await previousSnapshot(), list);

    trackings = list;
    lastRefresh = new Date();
    lastError = null;
    snapshot = snapshotOf(list);
    await store.save({ trackings: snapshot });
    await reportStatus(gladys, true);

    const summary = summarize(list);
    await gladys.publishChangedStates(accountStates(gladys, summary, latestUpdate(list)), {
      heartbeat: STATE_HEARTBEAT_MS,
    });
    const fired = await fireEvents(gladys, changes);
    logger.info(
      `${list.length} shipments, ${summary.not_delivered} not delivered, ${fired} scene events`,
    );
    onRefreshed?.(gladys);
    return summary;
  }

  return {
    /** Last list read (normalized), `null` before the first refresh. */
    get trackings() {
      return trackings;
    },
    get lastRefresh() {
      return lastRefresh;
    },
    get lastError() {
      return lastError;
    },

    /**
     * Read the account and publish everything. Concurrent calls (a poll and
     * a scene action) share one request. Resolves the counts, or `null`
     * without an API key.
     */
    refresh(gladys, config) {
      pending ??= doRefresh(gladys, config).finally(() => {
        pending = null;
      });
      return pending;
    },

    /** Forget the reported connection status (after a reconnection). */
    resetConnectionStatus() {
      reportedStatus = null;
    },

    /**
     * Add a shipment. A tracking number already in the account is not an
     * error: the existing shipment is returned, so a scene can run twice.
     */
    async addTracking(config, { tracking_number, title, slug }) {
      const number = String(tracking_number ?? '').trim();
      if (!number) {
        throw new Error('A tracking number is required.');
      }
      const api = client(config);
      try {
        const created = await api.createTracking({
          tracking_number: number,
          title: title?.trim(),
          slug: slug?.trim().toLowerCase(),
        });
        return normalizeTracking(created);
      } catch (err) {
        if (err instanceof AfterShipError && err.code === META_CODES.TRACKING_ALREADY_EXISTS) {
          const [existing] = await api.findTrackings(number, slug?.trim().toLowerCase());
          if (existing) return normalizeTracking(existing);
        }
        throw err;
      }
    },

    /** Remove every shipment with this number (and courier). Resolves the count. */
    async removeTracking(config, { tracking_number, slug }) {
      const number = String(tracking_number ?? '').trim();
      if (!number) {
        throw new Error('A tracking number is required.');
      }
      const api = client(config);
      const found = await api.findTrackings(number, slug?.trim().toLowerCase() || undefined);
      for (const tracking of found) {
        await api.deleteTracking(tracking.id);
      }
      return found.length;
    },
  };
}
