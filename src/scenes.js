// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, Gladys 5.1+), the counterpart of
// the Home Assistant `aftership.add_tracking` / `aftership.remove_tracking`
// actions, plus an on-demand refresh.
//
//   - `fields` arrive RESOLVED (scene variables substituted, defaults
//     applied, validated by the core);
//   - the resolved object holds the declared `outputs` (scalars only);
//   - throwing fails THIS action only, the scene continues: an expected
//     outcome (nothing to remove) is an output, never an error.
//
// Scene TRIGGERS go the other way: src/tracker.js fires them when a refresh
// sees a shipment change. A shipment added here is a baseline for the next
// refresh, never an event, so a scene cannot loop through the integration.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { AfterShipError } from './aftership.js';
import { refreshAfterChange } from './actions.js';
import { statusKeyOf } from './trackings.js';

const logger = createLogger({ name: 'scenes' });

function requireKey(config) {
  if (!config.api_key) {
    throw new AfterShipError('The AfterShip API key is not configured.', { status: 401 });
  }
}

export const SCENE_ACTIONS = {
  async add_tracking(gladys, { fields, config, tracker }) {
    logger.info('Scene action add_tracking');
    requireKey(config);
    const tracking = await tracker.addTracking(config, fields);
    await refreshAfterChange(gladys, { config, tracker });
    return {
      tracking_id: tracking.id,
      slug: tracking.slug,
      status: statusKeyOf(tracking.tag),
    };
  },

  async remove_tracking(gladys, { fields, config, tracker }) {
    logger.info('Scene action remove_tracking');
    requireKey(config);
    const removed = await tracker.removeTracking(config, fields);
    if (removed > 0) {
      await refreshAfterChange(gladys, { config, tracker });
    }
    return { removed };
  },

  async refresh_trackings(gladys, { config, tracker }) {
    logger.info('Scene action refresh_trackings');
    requireKey(config);
    const summary = await tracker.refresh(gladys, config);
    return {
      not_delivered: summary.not_delivered,
      out_for_delivery: summary.out_for_delivery,
      available_for_pickup: summary.available_for_pickup,
    };
  },
};
