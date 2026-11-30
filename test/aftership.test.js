import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  API_BASE_URL,
  AfterShipError,
  createAfterShipClient,
  normalizeTracking,
} from '../src/aftership.js';
import { fakeAfterShip, rawTracking } from './helpers.js';

test('the client refuses to start without an API key', () => {
  assert.throws(() => createAfterShipClient({ apiKey: '' }), AfterShipError);
});

test('listTrackings calls the versioned API with the key in the as-api-key header', async () => {
  const account = fakeAfterShip([rawTracking()]);
  const client = createAfterShipClient({ apiKey: 'good-key', fetch: account.fetch });
  const trackings = await client.listTrackings();
  assert.equal(trackings.length, 1);
  const [call] = account.calls;
  assert.equal(call.method, 'GET');
  assert.equal(`https://api.aftership.com${call.pathname}`, `${API_BASE_URL}/trackings`);
  assert.equal(call.init.headers['as-api-key'], 'good-key');
  assert.equal(call.query.limit, '200');
});

test('listTrackings follows the pagination cursor', async () => {
  const pages = [
    {
      trackings: [rawTracking({ id: 'a' })],
      pagination: { has_next_page: true, next_cursor: 'c2' },
    },
    { trackings: [rawTracking({ id: 'b' })], pagination: { has_next_page: false } },
  ];
  const cursors = [];
  const fetch = async (url) => {
    cursors.push(new URL(url).searchParams.get('cursor'));
    return { ok: true, status: 200, json: async () => ({ data: pages.shift() }) };
  };
  const client = createAfterShipClient({ apiKey: 'k', fetch });
  const trackings = await client.listTrackings();
  assert.deepEqual(
    trackings.map((t) => t.id),
    ['a', 'b'],
  );
  assert.deepEqual(cursors, [null, 'c2']);
});

test('an API refusal becomes an AfterShipError carrying the status and the meta code', async () => {
  const account = fakeAfterShip();
  const client = createAfterShipClient({ apiKey: 'wrong-key', fetch: account.fetch });
  await assert.rejects(client.listTrackings(), (err) => {
    assert.ok(err instanceof AfterShipError);
    assert.equal(err.status, 401);
    assert.equal(err.isAuthError, true);
    assert.equal(err.message, 'Invalid API key.');
    return true;
  });
});

test('a network failure becomes an AfterShipError without the key in the message', async () => {
  const fetch = async () => {
    throw new Error('getaddrinfo ENOTFOUND');
  };
  const client = createAfterShipClient({ apiKey: 'secret-key', fetch });
  await assert.rejects(client.listTrackings(), (err) => {
    assert.ok(err instanceof AfterShipError);
    assert.equal(err.isAuthError, false);
    assert.ok(!err.message.includes('secret-key'));
    return true;
  });
});

test('createTracking sends a flat body and omits the empty fields', async () => {
  const account = fakeAfterShip();
  const client = createAfterShipClient({ apiKey: 'good-key', fetch: account.fetch });
  const created = await client.createTracking({ tracking_number: 'XY123', title: '', slug: 'ups' });
  assert.equal(created.tracking_number, 'XY123');
  assert.deepEqual(JSON.parse(account.calls[0].init.body), {
    tracking_number: 'XY123',
    slug: 'ups',
  });
});

test('findTrackings filters on the number and the courier', async () => {
  const account = fakeAfterShip([
    rawTracking({ id: 'a', tracking_number: 'N1', slug: 'ups' }),
    rawTracking({ id: 'b', tracking_number: 'N1', slug: 'dhl' }),
    rawTracking({ id: 'c', tracking_number: 'N2', slug: 'ups' }),
  ]);
  const client = createAfterShipClient({ apiKey: 'good-key', fetch: account.fetch });
  assert.deepEqual(
    (await client.findTrackings('N1')).map((t) => t.id),
    ['a', 'b'],
  );
  assert.deepEqual(
    (await client.findTrackings('N1', 'dhl')).map((t) => t.id),
    ['b'],
  );
});

test('deleteTracking deletes by AfterShip id', async () => {
  const account = fakeAfterShip([rawTracking({ id: 'trk-9' })]);
  const client = createAfterShipClient({ apiKey: 'good-key', fetch: account.fetch });
  await client.deleteTracking('trk-9');
  assert.equal(account.trackings.length, 0);
  assert.equal(account.calls[0].method, 'DELETE');
});

test('normalizeTracking keeps what the integration uses', () => {
  const tracking = normalizeTracking(rawTracking());
  assert.equal(tracking.id, 'trk-1');
  assert.equal(tracking.title, 'New laptop');
  assert.equal(tracking.tag, 'InTransit');
  assert.equal(tracking.expected_delivery, '2026-12-02');
  assert.equal(tracking.message, 'Parcel in transit');
  assert.equal(tracking.checkpoint.id, 'trk-1-cp1');
  assert.equal(tracking.checkpoint.location, 'Paris, FRA');
  assert.match(tracking.link, /^https:\/\//);
});

test('normalizeTracking handles a shipment without checkpoint nor title', () => {
  const tracking = normalizeTracking(
    rawTracking({ title: '6A12345678901', checkpoints: [], expected: null, tag: null }),
  );
  assert.equal(tracking.title, null, 'a title equal to the number is no title');
  assert.equal(tracking.checkpoint, null);
  assert.equal(tracking.expected_delivery, null);
  assert.equal(tracking.tag, 'Pending');
});

test('normalizeTracking falls back to the public tracking page', () => {
  const tracking = normalizeTracking(
    rawTracking({ aftership_tracking_url: null, courier_tracking_link: 'http://insecure' }),
  );
  assert.equal(tracking.link, 'https://track.aftership.com/colissimo/6A12345678901');
});
