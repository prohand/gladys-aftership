import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ACTIONS } from '../src/actions.js';
import { createTracker } from '../src/tracker.js';
import { CONFIG, fakeAfterShip, rawTracking } from './helpers.js';

const LANGS = ['en', 'fr', 'de', 'es'];

function setup(trackings = []) {
  const gladys = createFakeGladys();
  const afterShip = fakeAfterShip(trackings);
  const tracker = createTracker({ fetch: afterShip.fetch });
  return { gladys, afterShip, tracker };
}

const assertMessage = (message, pattern) => {
  for (const lang of LANGS) assert.ok(message[lang], `missing ${lang}`);
  if (pattern) assert.match(message.en, pattern);
};

test('test_connection reports the shipment counts', async () => {
  const { gladys, tracker } = setup([
    rawTracking({ id: 'a', tag: 'InTransit' }),
    rawTracking({ id: 'b', tag: 'Delivered' }),
  ]);
  const message = await ACTIONS.test_connection(gladys, { fields: {}, config: CONFIG, tracker });
  assertMessage(message, /2 shipments, 1 not delivered/);
});

test('test_connection lets a refused key reach the user', async () => {
  const { gladys, tracker } = setup();
  await assert.rejects(
    ACTIONS.test_connection(gladys, {
      fields: {},
      config: { ...CONFIG, api_key: 'wrong-key' },
      tracker,
    }),
    /Invalid API key/,
  );
});

test('every action asks for the key first when none is saved', async () => {
  const { gladys, afterShip, tracker } = setup();
  for (const handler of Object.values(ACTIONS)) {
    const message = await handler(gladys, {
      fields: { tracking_number: 'N1' },
      config: { ...CONFIG, api_key: '' },
      tracker,
    });
    assertMessage(message, /API key/);
  }
  assert.equal(afterShip.calls.length, 0);
});

test('add_tracking then remove_tracking from the configuration screen', async () => {
  const { gladys, afterShip, tracker } = setup();
  const added = await ACTIONS.add_tracking(gladys, {
    fields: { tracking_number: 'N1', title: 'Shoes' },
    config: CONFIG,
    tracker,
  });
  assertMessage(added, /N1 tracked/);
  assert.equal(afterShip.trackings.length, 1);

  const removed = await ACTIONS.remove_tracking(gladys, {
    fields: { tracking_number: 'N1' },
    config: CONFIG,
    tracker,
  });
  assertMessage(removed, /N1 removed/);
  assert.equal(afterShip.trackings.length, 0);

  const none = await ACTIONS.remove_tracking(gladys, {
    fields: { tracking_number: 'N1' },
    config: CONFIG,
    tracker,
  });
  assertMessage(none, /No shipment N1/);
});
