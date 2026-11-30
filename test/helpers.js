// Test helpers: AfterShip trackings as the API returns them, and a fake
// `fetch` serving them. No test touches the network.

/** A raw AfterShip tracking (2026-07 API shape). */
export function rawTracking({
  id = 'trk-1',
  tracking_number = '6A12345678901',
  slug = 'colissimo',
  title = 'New laptop',
  tag = 'InTransit',
  checkpoints = [
    {
      hash: `${id}-cp1`,
      checkpoint_time: '2026-11-28T09:00:00+01:00',
      message: 'Parcel in transit',
      city: 'Paris',
      country_region: 'FRA',
      tag,
    },
  ],
  expected = '2026-12-02',
  ...rest
} = {}) {
  return {
    id,
    tracking_number,
    slug,
    title,
    tag,
    checkpoints,
    updated_at: '2026-11-28T09:05:00+00:00',
    courier_estimated_delivery_date: expected ? { estimated_delivery_date: expected } : null,
    aftership_tracking_url: `https://example.aftership.com/${tracking_number}`,
    ...rest,
  };
}

const json = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

/**
 * A fake AfterShip account behind `fetch`. `account.trackings` is the
 * mutable list; `account.calls` records every request.
 */
export function fakeAfterShip(trackings = []) {
  const account = { trackings: [...trackings], calls: [], failWith: null, apiKey: 'good-key' };
  account.fetch = async (url, init = {}) => {
    const { pathname, searchParams } = new URL(url);
    const method = init.method ?? 'GET';
    account.calls.push({ method, pathname, query: Object.fromEntries(searchParams), init });
    if (account.failWith) {
      return account.failWith();
    }
    if (init.headers?.['as-api-key'] !== account.apiKey) {
      return json(401, { meta: { code: 401, message: 'Invalid API key.' }, data: {} });
    }
    const path = pathname.replace('/tracking/2026-07', '');
    if (method === 'GET' && path === '/trackings') {
      const numbers = searchParams.get('tracking_numbers')?.split(',');
      const slug = searchParams.get('slug');
      const found = account.trackings.filter(
        (t) => (!numbers || numbers.includes(t.tracking_number)) && (!slug || t.slug === slug),
      );
      return json(200, {
        meta: { code: 200 },
        data: { trackings: found, pagination: { total: found.length, has_next_page: false } },
      });
    }
    if (method === 'POST' && path === '/trackings') {
      const body = JSON.parse(init.body);
      if (account.trackings.some((t) => t.tracking_number === body.tracking_number)) {
        return json(400, { meta: { code: 4003, message: 'Tracking already exists.' }, data: {} });
      }
      const created = rawTracking({
        id: `trk-${account.trackings.length + 1}`,
        tracking_number: body.tracking_number,
        slug: body.slug ?? 'detected-courier',
        title: body.title ?? body.tracking_number,
        tag: 'Pending',
        checkpoints: [],
        expected: null,
      });
      account.trackings.push(created);
      return json(201, { meta: { code: 201 }, data: created });
    }
    const remove = path.match(/^\/trackings\/([^/]+)$/);
    if (method === 'DELETE' && remove) {
      const index = account.trackings.findIndex((t) => t.id === decodeURIComponent(remove[1]));
      if (index === -1) {
        return json(404, { meta: { code: 4004, message: 'Tracking does not exist.' }, data: {} });
      }
      const [deleted] = account.trackings.splice(index, 1);
      return json(200, { meta: { code: 200 }, data: deleted });
    }
    return json(404, { meta: { code: 404, message: 'Not found' }, data: {} });
  };
  return account;
}

export const CONFIG = { api_key: 'good-key', poll_frequency: 900 };
