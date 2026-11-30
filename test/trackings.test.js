import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTracking } from '../src/aftership.js';
import {
  STATUSES,
  diffTrackings,
  latestUpdate,
  snapshotOf,
  statusKeyOf,
  summarize,
} from '../src/trackings.js';
import { rawTracking } from './helpers.js';

const shipment = (options) => normalizeTracking(rawTracking(options));

test('every AfterShip tag maps to its status, an unknown one to pending', () => {
  assert.equal(statusKeyOf('OutForDelivery'), 'out_for_delivery');
  assert.equal(statusKeyOf('delivered'), 'delivered');
  assert.equal(statusKeyOf('SomethingNew'), 'pending');
  assert.equal(statusKeyOf(undefined), 'pending');
});

test('status labels fit the 16-character widget badge in every language', () => {
  for (const status of STATUSES) {
    for (const lang of ['en', 'fr', 'de', 'es']) {
      assert.ok(status.label[lang], `${status.key}: missing ${lang}`);
      assert.ok(status.label[lang].length <= 16, `${status.key}.${lang} is too long`);
    }
  }
});

test('summarize counts per status, and not_delivered like the Home Assistant sensor', () => {
  const summary = summarize([
    shipment({ id: 'a', tag: 'InTransit' }),
    shipment({ id: 'b', tag: 'InTransit' }),
    shipment({ id: 'c', tag: 'Delivered' }),
    shipment({ id: 'd', tag: 'Exception' }),
  ]);
  assert.equal(summary.in_transit, 2);
  assert.equal(summary.delivered, 1);
  assert.equal(summary.exception, 1);
  assert.equal(summary.out_for_delivery, 0);
  assert.equal(summary.not_delivered, 3);
});

test('latestUpdate describes the most recent checkpoint', () => {
  const text = latestUpdate([
    shipment({
      id: 'a',
      title: 'Old',
      checkpoints: [{ hash: 'x', checkpoint_time: '2026-11-01T00:00:00Z', message: 'Old news' }],
    }),
    shipment({
      id: 'b',
      title: 'Shoes',
      tag: 'OutForDelivery',
      checkpoints: [
        { hash: 'y', checkpoint_time: '2026-11-29T08:00:00Z', message: 'With the driver' },
      ],
    }),
  ]);
  assert.equal(text, 'Shoes: Out for delivery - With the driver');
  assert.equal(latestUpdate([]), '');
});

test('the first refresh is a baseline: no change at all', () => {
  const changes = diffTrackings(null, [shipment()]);
  assert.deepEqual(changes, { statusChanges: [], newCheckpoints: [] });
});

test('a status change and a new checkpoint are both reported', () => {
  const before = snapshotOf([shipment({ tag: 'InTransit' })]);
  const after = shipment({
    tag: 'OutForDelivery',
    checkpoints: [{ hash: 'cp2', checkpoint_time: '2026-11-29T08:00:00Z', message: 'Out' }],
  });
  const { statusChanges, newCheckpoints } = diffTrackings(before, [after]);
  assert.equal(statusChanges.length, 1);
  assert.equal(statusChanges[0].status, 'out_for_delivery');
  assert.equal(statusChanges[0].previous_status, 'in_transit');
  assert.equal(newCheckpoints.length, 1);
});

test('an unchanged shipment and a new shipment report nothing', () => {
  const before = snapshotOf([shipment({ id: 'a' })]);
  const { statusChanges, newCheckpoints } = diffTrackings(before, [
    shipment({ id: 'a' }),
    shipment({ id: 'new', tag: 'Delivered' }),
  ]);
  assert.equal(statusChanges.length, 0);
  assert.equal(newCheckpoints.length, 0);
});
