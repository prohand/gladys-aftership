import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { createTracker } from '../src/tracker.js';
import { SHIPMENTS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { CONFIG, fakeAfterShip, rawTracking } from './helpers.js';

const widget = WIDGETS[SHIPMENTS_WIDGET];

function setup(trackings) {
  const gladys = createFakeGladys();
  const afterShip = fakeAfterShip(trackings);
  const tracker = createTracker({ fetch: afterShip.fetch });
  const get = (settings = {}, config = CONFIG) =>
    widget.get(gladys, { settings, language: 'fr', units: 'metric', config, tracker });
  return { gladys, afterShip, tracker, get };
}

const SHIPMENTS = [
  rawTracking({ id: 'a', title: 'Books', tag: 'InTransit' }),
  rawTracking({ id: 'b', title: 'Shoes', tag: 'OutForDelivery' }),
  rawTracking({ id: 'c', title: 'Phone', tag: 'Delivered' }),
];

test('the shipments content is rendered exactly as sent', async () => {
  const { get } = setup(SHIPMENTS);
  assert.deepEqual(validateWidgetContent(await get()), []);
  assert.deepEqual(validateWidgetContent(await get({ show_delivered: true })), []);
});

test('the most urgent shipment comes first, delivered ones only on demand', async () => {
  const { get } = setup(SHIPMENTS);
  const list = (await get()).components.find((c) => c.type === 'card-list');
  assert.deepEqual(
    list.items.map((item) => item.title),
    ['Shoes', 'Books'],
  );
  assert.equal(list.items[0].badge.text.fr, 'En livraison');
  assert.match(list.items[0].links[0].url, /^https:\/\//);
  const all = (await get({ show_delivered: true })).components.find((c) => c.type === 'card-list');
  assert.equal(all.items.length, 3);
});

test('at most 8 rows are listed', async () => {
  const many = Array.from({ length: 12 }, (_, i) =>
    rawTracking({ id: `t${i}`, tracking_number: `N${i}` }),
  );
  const { get } = setup(many);
  const content = await get();
  assert.equal(content.components.find((c) => c.type === 'card-list').items.length, 8);
  assert.deepEqual(validateWidgetContent(content), []);
});

test('an account without shipment on its way shows an empty state', async () => {
  const { get } = setup([rawTracking({ tag: 'Delivered' })]);
  const content = await get();
  assert.deepEqual(validateWidgetContent(content), []);
  assert.ok(content.components.some((c) => c.type === 'text' && c.text.en.includes('No shipment')));
});

test('a missing key or a refused one is explained in the widget', async () => {
  const { get } = setup([]);
  const noKey = await get({}, { ...CONFIG, api_key: '' });
  assert.deepEqual(validateWidgetContent(noKey), []);
  assert.match(noKey.components[0].text.en, /API key/);
  const refused = await get({}, { ...CONFIG, api_key: 'wrong-key' });
  assert.deepEqual(validateWidgetContent(refused), []);
  assert.match(refused.components[0].text.en, /refused/);
});

test('the live tiles reference features the integration publishes', async () => {
  const { gladys, get } = setup(SHIPMENTS);
  const featureIds = new Set(
    buildDiscoveredDevices(gladys).flatMap((device) => device.features.map((f) => f.external_id)),
  );
  const tiles = (await get()).components.filter((c) => c.device_feature);
  assert.equal(tiles.length, 2);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
});

test('the refresh button reads the account and answers a short toast', async () => {
  const { gladys, afterShip, tracker, get } = setup(SHIPMENTS);
  const button = (await get()).components.find((c) => c.type === 'button');
  const callsBefore = afterShip.calls.length;
  const toast = await widget.action(gladys, {
    actionKey: button.action.key,
    params: button.action.params ?? {},
    settings: {},
    config: CONFIG,
    tracker,
  });
  assert.equal(afterShip.calls.length, callsBefore + 1);
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.ok(toast[lang] && toast[lang].length <= 200);
  }
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { gladys, tracker } = setup([]);
  await assert.rejects(
    widget.action(gladys, {
      actionKey: 'unknown',
      params: {},
      settings: {},
      config: CONFIG,
      tracker,
    }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
