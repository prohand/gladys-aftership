import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { account, FEATURE, statusFeatureKey } from '../src/devices/account.js';
import { createMemoryStore } from '../src/store.js';
import { SCENE_TRIGGERS, createTracker } from '../src/tracker.js';
import { CONFIG, fakeAfterShip, rawTracking } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

function setup(trackings, options = {}) {
  const gladys = createFakeGladys();
  const afterShip = fakeAfterShip(trackings);
  const refreshed = [];
  const tracker = createTracker({
    fetch: afterShip.fetch,
    store: options.store ?? createMemoryStore(),
    onRefreshed: () => refreshed.push(Date.now()),
  });
  return { gladys, afterShip, tracker, refreshed };
}

test('a refresh publishes the counters and the latest update of the account device', async () => {
  const { gladys, tracker, refreshed } = setup([
    rawTracking({ id: 'a', tag: 'InTransit' }),
    rawTracking({ id: 'b', tag: 'OutForDelivery' }),
    rawTracking({ id: 'c', tag: 'Delivered' }),
  ]);
  const summary = await tracker.refresh(gladys, CONFIG);
  assert.equal(summary.not_delivered, 2);
  const feature = (key) => account.featureExternalId(gladys, key);
  assert.equal(gladys.fake.lastState(feature(FEATURE.NOT_DELIVERED)), 2);
  assert.equal(gladys.fake.lastState(feature(statusFeatureKey('out_for_delivery'))), 1);
  assert.equal(gladys.fake.lastState(feature(statusFeatureKey('delivered'))), 1);
  assert.ok(
    gladys.fake.states.some(
      (s) => s.device_feature_external_id === feature(FEATURE.LATEST_UPDATE) && s.text,
    ),
  );
  assert.equal(tracker.trackings.length, 3);
  assert.equal(refreshed.length, 1, 'the widget is nudged');
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('the first refresh fires no scene event, the next ones fire what changed', async () => {
  const { gladys, afterShip, tracker } = setup([rawTracking({ id: 'a', tag: 'InTransit' })]);
  await tracker.refresh(gladys, CONFIG);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'baseline');

  afterShip.trackings[0] = rawTracking({
    id: 'a',
    tag: 'Delivered',
    checkpoints: [
      {
        hash: 'a-cp2',
        checkpoint_time: '2026-11-30T10:00:00Z',
        message: 'Delivered to the mailbox',
        city: 'Lyon',
      },
    ],
  });
  await tracker.refresh(gladys, CONFIG);
  const keys = gladys.fake.sceneEvents.map((event) => event.key);
  assert.deepEqual(
    keys.sort(),
    [SCENE_TRIGGERS.NEW_CHECKPOINT, SCENE_TRIGGERS.STATUS_CHANGED].sort(),
  );
  const statusEvent = gladys.fake.sceneEvents.find((e) => e.key === SCENE_TRIGGERS.STATUS_CHANGED);
  assert.equal(statusEvent.data.status, 'delivered');
  assert.equal(statusEvent.data.previous_status, 'in_transit');
  assert.equal(statusEvent.data.title, 'New laptop');
  const checkpointEvent = gladys.fake.sceneEvents.find(
    (e) => e.key === SCENE_TRIGGERS.NEW_CHECKPOINT,
  );
  assert.equal(checkpointEvent.data.location, 'Lyon');

  await tracker.refresh(gladys, CONFIG);
  assert.equal(gladys.fake.sceneEvents.length, 2, 'an unchanged account fires nothing');
});

test('scene event data only carries keys the trigger declares, as primitives', async () => {
  const { gladys, afterShip, tracker } = setup([rawTracking({ id: 'a', tag: 'InTransit' })]);
  await tracker.refresh(gladys, CONFIG);
  afterShip.trackings[0] = rawTracking({
    id: 'a',
    tag: 'OutForDelivery',
    checkpoints: [{ hash: 'cp2', checkpoint_time: '2026-11-30T07:00:00Z', message: 'Out' }],
  });
  await tracker.refresh(gladys, CONFIG);
  assert.equal(gladys.fake.sceneEvents.length, 2);
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = manifest.scene_triggers.find((t) => t.key === key);
    assert.ok(trigger, `${key} is declared`);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}: data.${name} is not declared`);
      assert.ok(
        value === null || typeof value !== 'object',
        `${key}: data.${name} must be a primitive`,
      );
    }
    const statusOptions = trigger.fields
      .find((f) => f.key === 'status')
      .options.map((o) => o.value);
    assert.ok(
      statusOptions.includes(data.status),
      `${key}: status "${data.status}" is a filter option`,
    );
  }
});

test('the snapshot survives a restart: a change made meanwhile still fires', async () => {
  const store = createMemoryStore();
  const first = setup([rawTracking({ id: 'a', tag: 'InTransit' })], { store });
  await first.tracker.refresh(first.gladys, CONFIG);

  // Restart: a new tracker, the same store, the shipment delivered meanwhile.
  const second = setup([rawTracking({ id: 'a', tag: 'Delivered' })], { store });
  await second.tracker.refresh(second.gladys, CONFIG);
  assert.equal(
    second.gladys.fake.sceneEvents.filter((e) => e.key === SCENE_TRIGGERS.STATUS_CHANGED).length,
    1,
  );
});

test('without an API key, the refresh reports it and reads nothing', async () => {
  const { gladys, afterShip, tracker } = setup([]);
  assert.equal(await tracker.refresh(gladys, { ...CONFIG, api_key: '' }), null);
  assert.equal(afterShip.calls.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /API key/);
});

test('a refused key is reported in the configuration screen, once', async () => {
  const { gladys, tracker } = setup([]);
  const wrong = { ...CONFIG, api_key: 'wrong-key' };
  await assert.rejects(tracker.refresh(gladys, wrong));
  await assert.rejects(tracker.refresh(gladys, wrong));
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /refused the API key/);
  assert.equal(gladys.fake.connectionStatuses.length, 1, 'an unchanged status is not re-sent');
  assert.equal(tracker.lastError.status, 401);

  await tracker.refresh(gladys, CONFIG);
  assert.equal(gladys.fake.connectionStatus.connected, true, 'back to connected');
});

test('concurrent refreshes share one AfterShip request', async () => {
  const { gladys, afterShip, tracker } = setup([rawTracking()]);
  await Promise.all([tracker.refresh(gladys, CONFIG), tracker.refresh(gladys, CONFIG)]);
  assert.equal(afterShip.calls.length, 1);
});

test('addTracking returns the existing shipment when the number is already tracked', async () => {
  const { afterShip, tracker } = setup([rawTracking({ id: 'a', tracking_number: 'N1' })]);
  const tracking = await tracker.addTracking(CONFIG, { tracking_number: ' N1 ' });
  assert.equal(tracking.id, 'a');
  assert.equal(afterShip.trackings.length, 1);
});

test('addTracking refuses an empty tracking number', async () => {
  const { tracker } = setup([]);
  await assert.rejects(tracker.addTracking(CONFIG, { tracking_number: '  ' }), /required/);
});

test('removeTracking removes every shipment with the number and returns the count', async () => {
  const { afterShip, tracker } = setup([
    rawTracking({ id: 'a', tracking_number: 'N1', slug: 'ups' }),
    rawTracking({ id: 'b', tracking_number: 'N1', slug: 'dhl' }),
  ]);
  assert.equal(await tracker.removeTracking(CONFIG, { tracking_number: 'N1', slug: 'UPS' }), 1);
  assert.deepEqual(
    afterShip.trackings.map((t) => t.id),
    ['b'],
  );
  assert.equal(await tracker.removeTracking(CONFIG, { tracking_number: 'nope' }), 0);
});
