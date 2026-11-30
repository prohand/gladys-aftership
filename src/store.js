// -----------------------------------------------------------------------------
// Snapshot of the shipments between two runs, so a shipment delivered while
// the integration was stopped (Gladys update, reboot) still fires its scene
// event at the next refresh.
//
// The container rootfs is read-only: the file lives under /data, the one
// writable volume. A store that cannot read or write only loses that
// continuity, never the integration: errors are logged and swallowed.
// -----------------------------------------------------------------------------

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'store' });

export const DEFAULT_SNAPSHOT_PATH = '/data/trackings.json';

/** File-backed store (production). */
export function createFileStore(path = DEFAULT_SNAPSHOT_PATH) {
  return {
    async load() {
      try {
        const parsed = JSON.parse(await readFile(path, 'utf8'));
        return parsed && typeof parsed.trackings === 'object' ? parsed : null;
      } catch (err) {
        if (err.code !== 'ENOENT') {
          logger.warn(`Ignoring an unreadable snapshot: ${err.message}`);
        }
        return null;
      }
    },
    async save(snapshot) {
      try {
        await mkdir(dirname(path), { recursive: true });
        // Write then rename: a crash mid-write never leaves a truncated file.
        const tmp = `${path}.tmp`;
        await writeFile(tmp, JSON.stringify(snapshot));
        await rename(tmp, path);
      } catch (err) {
        logger.warn(`Could not save the snapshot: ${err.message}`);
      }
    },
  };
}

/** In-memory store (tests, or a run without /data). */
export function createMemoryStore(initial = null) {
  let snapshot = initial;
  return {
    async load() {
      return snapshot;
    },
    async save(next) {
      snapshot = next;
    },
  };
}
