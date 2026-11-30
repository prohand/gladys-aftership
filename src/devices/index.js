// -----------------------------------------------------------------------------
// Device registry.
//
// Each device type lives in its own file and exposes the same shape:
//   - key                         : short identifier (used in logs)
//   - deviceExternalId(gladys)    : the device external_id (for dispatch)
//   - buildDevice(gladys)         : the discovery payload sent to Gladys. Every
//     feature carries `name`, `min`, `max`, `read_only` and `has_feedback`
//   - onPoll(gladys, { config, tracker }) (optional): periodic read, for a
//     device published with a `poll_frequency` (see createPoller below)
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { account } from './account.js';

export const DEVICE_BLUEPRINTS = [account];

/** The discovery payload for Gladys (all devices). */
export function buildDiscoveredDevices(gladys) {
  return DEVICE_BLUEPRINTS.map((bp) => bp.buildDevice(gladys));
}

/** The blueprint owning a device, from its external_id. */
export function findBlueprintByDevice(gladys, device) {
  return DEVICE_BLUEPRINTS.find((bp) => bp.deviceExternalId(gladys) === device.external_id);
}

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 900 s interval does not slip to 960 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/**
 * Create the `onPoll` dispatcher: route the poll to the owner blueprint, at
 * the refresh interval the user chose (`poll_frequency` config, in seconds).
 *
 * Gladys polls at most once a minute and reads the device `poll_frequency`
 * only when the device is created: the slower interval of the config is
 * applied here by skipping the polls in between, so the user can change it
 * at any time.
 *
 * Resolves `true` when the device was read, `false` when the poll was
 * skipped. A read that throws is retried at the next poll.
 */
export function createPoller() {
  const lastReads = new Map();
  return async function pollDevice(gladys, device, context) {
    const blueprint = findBlueprintByDevice(gladys, device);
    if (!blueprint || typeof blueprint.onPoll !== 'function') {
      return false;
    }
    const now = Date.now();
    const lastRead = lastReads.get(device.external_id);
    if (
      lastRead !== undefined &&
      now - lastRead < context.config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await blueprint.onPoll(gladys, context);
    lastReads.set(device.external_id, now);
    return true;
  };
}
