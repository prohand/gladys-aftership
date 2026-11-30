// -----------------------------------------------------------------------------
// Device type: AFTERSHIP ACCOUNT
//
// The Gladys counterpart of the Home Assistant "aftership" sensor: one device
// for the account, whose main feature is the number of shipments not
// delivered, next to one counter per status and the latest shipment update.
// Shipments come and go every week: they are not devices, they are the rows
// of the dashboard widget and the data of the scene events.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { STATUSES } from '../trackings.js';

const DEVICE_TYPE = 'account';

// One API key = one AfterShip account, and the Tracking API exposes no
// account id: the device is the account of the configured key. A constant
// keeps it (and its history) when the user rotates the key.
const PLATFORM_ID = 'aftership';

// Upper bound of the counters: far above a household account.
const COUNTER_MAX = 1000;

export const FEATURE = {
  NOT_DELIVERED: 'not-delivered',
  LATEST_UPDATE: 'latest-update',
};

/** Feature key of the counter of one status (`in_transit` -> `in-transit`). */
export const statusFeatureKey = (statusKey) => statusKey.replaceAll('_', '-');

const counter = (ids, key, name, keepHistory) => ({
  name,
  external_id: ids.feature(key),
  category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
  type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
  min: 0,
  max: COUNTER_MAX,
  read_only: true,
  has_feedback: false,
  keep_history: keepHistory,
});

export const account = {
  key: DEVICE_TYPE,

  deviceExternalId(gladys) {
    return gladys.externalIds(DEVICE_TYPE, PLATFORM_ID).device;
  },

  featureExternalId(gladys, key) {
    return gladys.externalIds(DEVICE_TYPE, PLATFORM_ID).feature(key);
  },

  buildDevice(gladys) {
    const ids = gladys.externalIds(DEVICE_TYPE, PLATFORM_ID);
    return {
      name: 'AfterShip',
      external_id: ids.device,
      // Gladys polls at most once a minute; the refresh interval of the
      // config is applied by the poll dispatcher (createPoller, ./index.js).
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      features: [
        counter(ids, FEATURE.NOT_DELIVERED, 'Shipments not delivered', true),
        ...STATUSES.map((status) =>
          counter(ids, statusFeatureKey(status.key), `Shipments: ${status.label.en}`, false),
        ),
        {
          name: 'Latest shipment update',
          external_id: ids.feature(FEATURE.LATEST_UPDATE),
          category: DEVICE_FEATURE_CATEGORIES.TEXT,
          type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
          min: 0,
          max: 0,
          read_only: true,
          has_feedback: false,
          keep_history: false,
        },
      ],
    };
  },

  async onPoll(gladys, { config, tracker }) {
    await tracker.refresh(gladys, config);
  },
};

/**
 * The states of the account device for one refresh.
 * @param {ReturnType<import('../trackings.js').summarize>} summary
 * @param {string} latest one-line latest update
 */
export function accountStates(gladys, summary, latest) {
  return [
    {
      device_feature_external_id: account.featureExternalId(gladys, FEATURE.NOT_DELIVERED),
      state: summary.not_delivered,
    },
    ...STATUSES.map((status) => ({
      device_feature_external_id: account.featureExternalId(gladys, statusFeatureKey(status.key)),
      state: summary[status.key],
    })),
    ...(latest
      ? [
          {
            device_feature_external_id: account.featureExternalId(gladys, FEATURE.LATEST_UPDATE),
            text: latest,
          },
        ]
      : []),
  ];
}
