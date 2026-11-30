// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys from the `config_schema` of
// `gladys-assistant-integration.json`; the SDK fetches it (`getConfig()`) and
// reports every change (`onConfigUpdated()`). This module only applies the
// defaults and the bounds, so the rest of the code never handles `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST match the `default` values of the manifest config_schema.
export const DEFAULT_CONFIG = {
  api_key: '',
  // Seconds between two refreshes. AfterShip updates a shipment every few
  // hours at best; Home Assistant refreshes every 15 minutes.
  poll_frequency: 900,
};

// Bounds of poll_frequency, as declared in the manifest.
export const POLL_FREQUENCY_MIN = 300;
export const POLL_FREQUENCY_MAX = 3600;

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const pollFrequency = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    // A key pasted from the AfterShip admin often carries a stray space.
    api_key: typeof raw.api_key === 'string' ? raw.api_key.trim() : DEFAULT_CONFIG.api_key,
    poll_frequency: Number.isFinite(pollFrequency)
      ? Math.min(POLL_FREQUENCY_MAX, Math.max(POLL_FREQUENCY_MIN, pollFrequency))
      : DEFAULT_CONFIG.poll_frequency,
  };
}
