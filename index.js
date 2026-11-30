// -----------------------------------------------------------------------------
// Entry point of the AfterShip integration for Gladys.
//
// SDK wiring only: the AfterShip logic lives in src/. This file
//   1. instantiates the SDK (connection, auth, reconnection: handled for you);
//   2. registers the handlers BEFORE connect();
//   3. connects, publishes the account device and runs a first refresh.
//
// The SDK reads GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN and
// GLADYS_INTEGRATION_SELECTOR, provided by the Gladys supervisor.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { ACTIONS } from './src/actions.js';
import { normalizeConfig } from './src/config.js';
import { account } from './src/devices/account.js';
import { buildDiscoveredDevices, createPoller } from './src/devices/index.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { createFileStore } from './src/store.js';
import { createTracker } from './src/tracker.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

// The shipment tracker; its snapshot lives under /data (the only writable
// volume), and every refresh nudges the dashboard widget.
const tracker = createTracker({ store: createFileStore(), onRefreshed: refreshWidgets });

const context = () => ({ config, tracker });

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys));
});

// --- Polling: Gladys polls the account device once a minute ------------------
// The poller refreshes at the interval chosen in the configuration.
const pollDevice = createPoller();
gladys.onPoll(async (device) => {
  await pollDevice(gladys, device, context());
});

// --- Manifest actions: buttons of the Configuration screen -------------------
for (const [key, handler] of Object.entries(ACTIONS)) {
  gladys.onAction(key, (fields) => handler(gladys, { fields, ...context() }));
}

// --- Scene actions -----------------------------------------------------------
// Scene TRIGGERS need no handler: src/tracker.js fires them on refresh.
for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(key, (fields) => handler(gladys, { fields, ...context() }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [key, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(key, (request) => widget.get(gladys, { ...request, ...context() }));
  gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings, ...context() }),
  );
}

// First refresh on (re)connection, routed through the poller so the next poll
// does not read the account again right away (and a quick reconnection does
// not either).
async function refreshNow() {
  try {
    await pollDevice(gladys, { external_id: account.deviceExternalId(gladys) }, context());
  } catch (err) {
    logger.error(`AfterShip refresh failed: ${err.message}`);
  }
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  const previousKey = config.api_key;
  config = normalizeConfig(newConfig);
  logger.info('Configuration updated');
  if (config.api_key !== previousKey) {
    // A new key may be a new account: read it now instead of at the next poll.
    await tracker.refresh(gladys, config).catch((err) => {
      logger.error(`AfterShip refresh failed: ${err.message}`);
    });
  }
  refreshWidgets(gladys);
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys));
    // The connection status reported before the disconnection may be stale
    // core-side: report it again at the next refresh.
    tracker.resetConnectionStatus();
    await refreshNow();
    refreshWidgets(gladys);
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
  }
});

// --- Graceful shutdown -------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the AfterShip integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
