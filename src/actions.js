// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen (manifest
// `actions`). Each handler resolves the message shown under the button; a
// thrown error is shown instead.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { statusKeyOf, statusOf } from './trackings.js';

const logger = createLogger({ name: 'actions' });

const NO_KEY = {
  en: 'Enter and save your AfterShip API key first.',
  fr: "Saisissez et enregistrez d'abord votre clé d'API AfterShip.",
  de: 'Geben Sie zuerst Ihren AfterShip-API-Schlüssel ein und speichern Sie ihn.',
  es: 'Primero introduzca y guarde su clave de API de AfterShip.',
};

/**
 * Refresh after a change made by the user, so the counters and the widget
 * follow at once. A failure here does not fail the change itself.
 */
export async function refreshAfterChange(gladys, { config, tracker }) {
  try {
    await tracker.refresh(gladys, config);
  } catch (err) {
    logger.warn(`Refresh after a change failed: ${err.message}`);
  }
}

export const ACTIONS = {
  async test_connection(gladys, { config, tracker }) {
    if (!config.api_key) return NO_KEY;
    const summary = await tracker.refresh(gladys, config);
    const total = tracker.trackings.length;
    const open = summary.not_delivered;
    return {
      en: `Connected to AfterShip: ${total} shipments, ${open} not delivered.`,
      fr: `Connecté à AfterShip : ${total} envois, ${open} non livrés.`,
      de: `Mit AfterShip verbunden: ${total} Sendungen, ${open} nicht zugestellt.`,
      es: `Conectado a AfterShip: ${total} envíos, ${open} sin entregar.`,
    };
  },

  async add_tracking(gladys, { fields, config, tracker }) {
    if (!config.api_key) return NO_KEY;
    const tracking = await tracker.addTracking(config, fields);
    await refreshAfterChange(gladys, { config, tracker });
    const label = statusOf(statusKeyOf(tracking.tag)).label;
    const courier = tracking.slug ?? '?';
    return {
      en: `Shipment ${tracking.tracking_number} tracked (${courier}, ${label.en}).`,
      fr: `Envoi ${tracking.tracking_number} suivi (${courier}, ${label.fr}).`,
      de: `Sendung ${tracking.tracking_number} wird verfolgt (${courier}, ${label.de}).`,
      es: `Envío ${tracking.tracking_number} en seguimiento (${courier}, ${label.es}).`,
    };
  },

  async remove_tracking(gladys, { fields, config, tracker }) {
    if (!config.api_key) return NO_KEY;
    const removed = await tracker.removeTracking(config, fields);
    if (removed === 0) {
      return {
        en: `No shipment ${fields.tracking_number} in the AfterShip account.`,
        fr: `Aucun envoi ${fields.tracking_number} dans le compte AfterShip.`,
        de: `Keine Sendung ${fields.tracking_number} im AfterShip-Konto.`,
        es: `Ningún envío ${fields.tracking_number} en la cuenta de AfterShip.`,
      };
    }
    await refreshAfterChange(gladys, { config, tracker });
    return {
      en: `Shipment ${fields.tracking_number} removed from AfterShip.`,
      fr: `Envoi ${fields.tracking_number} retiré d'AfterShip.`,
      de: `Sendung ${fields.tracking_number} aus AfterShip entfernt.`,
      es: `Envío ${fields.tracking_number} eliminado de AfterShip.`,
    };
  },
};
