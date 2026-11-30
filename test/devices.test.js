import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_BLUEPRINTS,
  buildDiscoveredDevices,
  createPoller,
  findBlueprintByDevice,
} from '../src/devices/index.js';
import { account, accountStates, FEATURE } from '../src/devices/account.js';
import { normalizeConfig } from '../src/config.js';
import { createTracker } from '../src/tracker.js';
import { summarize } from '../src/trackings.js';
import { CONFIG, fakeAfterShip, rawTracking } from './helpers.js';

const gladys = createFakeGladys();

test('every blueprint exposes the required shape', () => {
  for (const bp of DEVICE_BLUEPRINTS) {
    assert.equal(typeof bp.key, 'string');
    assert.equal(typeof bp.deviceExternalId, 'function');
    assert.equal(typeof bp.buildDevice, 'function');
  }
});

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API does (external_id
  // prefix, known category/type/unit, poll_frequency, feature columns).
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh));
  assert.equal(fresh.fake.discoveredDevices.length, DEVICE_BLUEPRINTS.length);
});

test('every feature carries the columns Gladys needs to create it', () => {
  for (const device of buildDiscoveredDevices(gladys)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name ?? feature.external_id}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min`);
      assert.ok(Number.isFinite(feature.max), `${where}: max`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('feature external_ids are unique and stable', () => {
  const [device] = buildDiscoveredDevices(gladys);
  const ids = device.features.map((f) => f.external_id);
  assert.equal(new Set(ids).size, ids.length);
  // Keys users' scenes and dashboards rely on: never rename them.
  assert.ok(ids.includes(`${device.external_id}:not-delivered`));
  assert.ok(ids.includes(`${device.external_id}:out-for-delivery`));
  assert.ok(ids.includes(`${device.external_id}:latest-update`));
});

test('the account device is polled every minute (the poller applies the interval)', () => {
  const device = account.buildDevice(gladys);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  assert.equal(device.should_poll, true);
});

test('the main feature counts the shipments not delivered', () => {
  const device = account.buildDevice(gladys);
  const main = device.features.find((f) => f.external_id.endsWith(`:${FEATURE.NOT_DELIVERED}`));
  assert.equal(main.category, DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR);
  assert.equal(main.keep_history, true);
});

test('Gladys accepts the states of the account device', async () => {
  const fresh = createFakeGladys();
  const states = accountStates(fresh, summarize([]), 'Shoes: Delivered');
  await fresh.publishStates(states);
  assert.equal(fresh.fake.states.length, states.length);
});

test('findBlueprintByDevice routes an external_id to its blueprint', () => {
  assert.equal(
    findBlueprintByDevice(gladys, { external_id: account.deviceExternalId(gladys) }),
    account,
  );
  assert.equal(findBlueprintByDevice(gladys, { external_id: 'nope' }), undefined);
});

test('the poller reads the account at the refresh interval of the config', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const fresh = createFakeGladys();
  const afterShip = fakeAfterShip([rawTracking()]);
  const tracker = createTracker({ fetch: afterShip.fetch });
  const pollDevice = createPoller();
  const device = { external_id: account.deviceExternalId(fresh) };
  const context = { config: normalizeConfig({ ...CONFIG, poll_frequency: 300 }), tracker };

  assert.equal(await pollDevice(fresh, device, context), true, 'the first poll reads');
  for (let minute = 1; minute < 5; minute += 1) {
    t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
    assert.equal(await pollDevice(fresh, device, context), false, `skipped at ${minute} min`);
  }
  t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES - 50);
  assert.equal(await pollDevice(fresh, device, context), true, 'read again at 5 min');
  assert.equal(afterShip.calls.length, 2);
});

test('the poller retries a failed read at the next poll', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const fresh = createFakeGladys();
  const afterShip = fakeAfterShip([rawTracking()]);
  afterShip.failWith = () => {
    throw new Error('network down');
  };
  const tracker = createTracker({ fetch: afterShip.fetch });
  const pollDevice = createPoller();
  const device = { external_id: account.deviceExternalId(fresh) };
  const context = { config: normalizeConfig(CONFIG), tracker };

  await assert.rejects(pollDevice(fresh, device, context), /unreachable/);
  afterShip.failWith = null;
  t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  assert.equal(await pollDevice(fresh, device, context), true, 'not delayed by the failure');
});

test('the poller ignores an unknown device', async () => {
  const pollDevice = createPoller();
  const context = { config: normalizeConfig(CONFIG), tracker: createTracker() };
  assert.equal(await pollDevice(gladys, { external_id: 'nope' }, context), false);
});
