import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFileStore } from '../src/store.js';

test('the file store saves and loads the snapshot', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'aftership-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = createFileStore(join(dir, 'nested', 'trackings.json'));
  assert.equal(await store.load(), null, 'no file yet');
  const snapshot = { trackings: { a: { status: 'in_transit', checkpoint: 'cp1' } } };
  await store.save(snapshot);
  assert.deepEqual(await store.load(), snapshot);
});

test('a corrupted snapshot is ignored, not fatal', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'aftership-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'trackings.json');
  await writeFile(path, '{not json');
  assert.equal(await createFileStore(path).load(), null);
});

test('a store that cannot write does not throw', async () => {
  // A path under a file: mkdir fails, like a read-only rootfs would.
  const store = createFileStore('/dev/null/trackings.json');
  await store.save({ trackings: {} });
});
