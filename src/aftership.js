// -----------------------------------------------------------------------------
// AfterShip Tracking API client (cloud).
//
// The versioned API (`/tracking/<version>/...`) replaces the legacy `/v4` one
// the Home Assistant integration still calls. Every response is an envelope
// `{ meta: { code, message }, data }`; the key travels in the `as-api-key`
// header and is never logged.
// -----------------------------------------------------------------------------

export const API_BASE_URL = 'https://api.aftership.com/tracking/2026-07';

// Page size of GET /trackings (AfterShip allows 200 at most), and how many
// pages a refresh follows: 1 000 shipments is far beyond a household account,
// and a bound keeps one refresh from looping on a broken cursor.
const PAGE_SIZE = 200;
const MAX_PAGES = 5;
const REQUEST_TIMEOUT_MS = 15_000;

// Public tracking page, used when the API gives no link (same fallback as the
// Home Assistant integration).
const PUBLIC_TRACKING_BASE = 'https://track.aftership.com';

/** An error answered by AfterShip (or the network), with the API meta code. */
export class AfterShipError extends Error {
  constructor(message, { status = 0, code = null } = {}) {
    super(message);
    this.name = 'AfterShipError';
    this.status = status;
    this.code = code;
  }

  /** The key is missing, wrong or revoked, or the plan has no Tracking API. */
  get isAuthError() {
    return this.status === 401 || this.status === 403;
  }
}

/** AfterShip meta codes the integration reacts to. */
export const META_CODES = {
  TRACKING_ALREADY_EXISTS: 4003,
  TRACKING_DOES_NOT_EXIST: 4004,
};

/**
 * Build a client bound to one API key.
 * @param {{ apiKey: string, fetch?: typeof fetch }} options
 */
export function createAfterShipClient({ apiKey, fetch = globalThis.fetch }) {
  if (!apiKey) {
    throw new AfterShipError('The AfterShip API key is not configured.', { status: 401 });
  }

  async function request(method, path, { query, body } = {}) {
    const url = new URL(`${API_BASE_URL}${path}`);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          'as-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'gladys-aftership',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new AfterShipError(`AfterShip is unreachable: ${err.message}`);
    }
    let payload = {};
    try {
      payload = await response.json();
    } catch {
      // A proxy error page or an empty body: the HTTP status says enough.
    }
    if (!response.ok) {
      const meta = payload?.meta ?? {};
      throw new AfterShipError(meta.message || `AfterShip answered HTTP ${response.status}`, {
        status: response.status,
        code: meta.code ?? null,
      });
    }
    return payload?.data ?? {};
  }

  return {
    /** Every tracking of the account (raw AfterShip objects). */
    async listTrackings(query = {}) {
      const trackings = [];
      let cursor;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const data = await request('GET', '/trackings', {
          query: { limit: PAGE_SIZE, ...query, cursor },
        });
        trackings.push(...(data.trackings ?? []));
        const next = data.pagination?.next_cursor;
        if (!data.pagination?.has_next_page || !next) {
          break;
        }
        cursor = next;
      }
      return trackings;
    },

    /** Trackings matching one tracking number (and courier, when given). */
    async findTrackings(trackingNumber, slug) {
      const found = await this.listTrackings({ tracking_numbers: trackingNumber, slug });
      return found.filter(
        (tracking) =>
          tracking.tracking_number === trackingNumber && (!slug || tracking.slug === slug),
      );
    },

    /** Add a shipment; AfterShip detects the courier when `slug` is empty. */
    async createTracking({ tracking_number, title, slug }) {
      const body = { tracking_number };
      if (title) body.title = title;
      if (slug) body.slug = slug;
      return request('POST', '/trackings', { body });
    },

    async deleteTracking(id) {
      return request('DELETE', `/trackings/${encodeURIComponent(id)}`);
    },
  };
}

// Earliest known estimate, from the most to the least reliable source.
function expectedDelivery(raw) {
  return (
    raw.latest_estimated_delivery?.datetime ??
    raw.custom_estimated_delivery_date?.estimated_delivery_date ??
    raw.courier_estimated_delivery_date?.estimated_delivery_date ??
    raw.aftership_estimated_delivery_date?.estimated_delivery_date ??
    null
  );
}

function trackingLink(raw) {
  const candidates = [raw.aftership_tracking_url, raw.courier_tracking_link];
  const https = candidates.find((url) => typeof url === 'string' && url.startsWith('https://'));
  if (https) return https;
  if (raw.slug && raw.tracking_number) {
    return `${PUBLIC_TRACKING_BASE}/${encodeURIComponent(raw.slug)}/${encodeURIComponent(raw.tracking_number)}`;
  }
  return null;
}

/**
 * Reduce a raw AfterShip tracking to what the integration uses. `status` is
 * the AfterShip tag (`InTransit`...), mapped to a status key by
 * src/trackings.js.
 */
export function normalizeTracking(raw) {
  const checkpoints = Array.isArray(raw.checkpoints) ? raw.checkpoints : [];
  const last = checkpoints.at(-1) ?? null;
  const location = last
    ? (last.location ??
      ([last.city, last.state, last.country_region_name ?? last.country_region]
        .filter(Boolean)
        .join(', ') ||
        null))
    : null;
  return {
    id: raw.id,
    tracking_number: raw.tracking_number,
    slug: raw.slug ?? null,
    title: raw.title && raw.title !== raw.tracking_number ? raw.title : null,
    tag: raw.tag ?? 'Pending',
    updated_at: raw.updated_at ?? null,
    expected_delivery: expectedDelivery(raw),
    link: trackingLink(raw),
    checkpoint: last
      ? {
          // The hash identifies a checkpoint; the time is the fallback for
          // couriers whose checkpoints carry none.
          id: last.hash ?? last.checkpoint_time ?? last.created_at ?? null,
          time: last.checkpoint_time ?? last.created_at ?? null,
          message: last.message ?? last.subtag_message ?? null,
          location,
        }
      : null,
    message: last?.message ?? raw.subtag_message ?? null,
  };
}
