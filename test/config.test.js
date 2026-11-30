import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig trims the API key', () => {
  assert.equal(normalizeConfig({ api_key: '  abc123 \n' }).api_key, 'abc123');
  assert.equal(normalizeConfig({ api_key: null }).api_key, '');
});

test('normalizeConfig coerces the refresh interval coming from a form', () => {
  const config = normalizeConfig({ poll_frequency: '600' });
  assert.equal(config.poll_frequency, 600);
  assert.equal(typeof config.poll_frequency, 'number');
});

test('normalizeConfig keeps the refresh interval within its bounds', () => {
  assert.equal(normalizeConfig({ poll_frequency: 10 }).poll_frequency, 300);
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 900);
});
