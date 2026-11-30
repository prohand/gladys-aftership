import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { createTracker } from '../src/tracker.js';
import { CONFIG, fakeAfterShip, rawTracking } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

function setup(trackings = []) {
  const gladys = createFakeGladys();
  const afterShip = fakeAfterShip(trackings);
  const tracker = createTracker({ fetch: afterShip.fetch });
  return { gladys, afterShip, tracker };
}

function assertDeclaredOutputs(key, outputs) {
  const declared = keysOf(manifest.scene_actions.find((a) => a.key === key).outputs);
  for (const [name, value] of Object.entries(outputs)) {
    assert.ok(declared.includes(name), `${key}: output "${name}" is not declared`);
    assert.ok(value === null || typeof value !== 'object', `${key}: output "${name}" is a scalar`);
  }
}

test('add_tracking adds the shipment and returns the declared outputs', async () => {
  const { gladys, afterShip, tracker } = setup();
  const outputs = await SCENE_ACTIONS.add_tracking(gladys, {
    fields: { tracking_number: 'NEW1', title: 'Shoes', slug: 'UPS' },
    config: CONFIG,
    tracker,
  });
  assert.equal(afterShip.trackings.length, 1);
  assert.equal(afterShip.trackings[0].slug, 'ups', 'the courier code is lower-cased');
  assert.deepEqual(outputs, { tracking_id: 'trk-1', slug: 'ups', status: 'pending' });
  assertDeclaredOutputs('add_tracking', outputs);
  assert.equal(tracker.trackings.length, 1, 'the counters are refreshed at once');
  assert.equal(gladys.fake.sceneEvents.length, 0, 'an added shipment fires no event');
});

test('remove_tracking returns how many shipments were removed, 0 is not an error', async () => {
  const { gladys, tracker } = setup([rawTracking({ tracking_number: 'N1' })]);
  const removed = await SCENE_ACTIONS.remove_tracking(gladys, {
    fields: { tracking_number: 'N1' },
    config: CONFIG,
    tracker,
  });
  assert.deepEqual(removed, { removed: 1 });
  assertDeclaredOutputs('remove_tracking', removed);
  const none = await SCENE_ACTIONS.remove_tracking(gladys, {
    fields: { tracking_number: 'N1' },
    config: CONFIG,
    tracker,
  });
  assert.deepEqual(none, { removed: 0 });
});

test('refresh_trackings returns the counters', async () => {
  const { gladys, tracker } = setup([
    rawTracking({ id: 'a', tag: 'OutForDelivery' }),
    rawTracking({ id: 'b', tag: 'AvailableForPickup' }),
    rawTracking({ id: 'c', tag: 'Delivered' }),
  ]);
  const outputs = await SCENE_ACTIONS.refresh_trackings(gladys, {
    fields: {},
    config: CONFIG,
    tracker,
  });
  assert.deepEqual(outputs, { not_delivered: 2, out_for_delivery: 1, available_for_pickup: 1 });
  assertDeclaredOutputs('refresh_trackings', outputs);
});

test('a scene action fails clearly without an API key', async () => {
  const { gladys, tracker } = setup();
  for (const handler of Object.values(SCENE_ACTIONS)) {
    await assert.rejects(
      handler(gladys, {
        fields: { tracking_number: 'N1' },
        config: { ...CONFIG, api_key: '' },
        tracker,
      }),
      /API key/,
    );
  }
});

test('the scene actions run through the SDK like Gladys calls them', async () => {
  const { gladys, tracker } = setup([rawTracking()]);
  gladys.onSceneAction('refresh_trackings', (fields) =>
    SCENE_ACTIONS.refresh_trackings(gladys, { fields, config: CONFIG, tracker }),
  );
  const ack = await gladys.fake.sceneAction('refresh_trackings', {});
  assert.equal(ack.success, true);
  assert.equal(ack.data.not_delivered ?? ack.data.outputs?.not_delivered, 1);
});
