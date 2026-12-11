import { rmSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { paths } from './config/paths';
import { logger } from './util';

// The image's health check: the bot rewrites DATA_DIR/heartbeat every INTERVAL while
// isAlive() says so, and the check fails once the file is older than a few intervals.
// The bot has no port to ask instead.
export const HEARTBEAT_FILE = resolve(paths.data, 'heartbeat');
const INTERVAL = 15_000;

// At startup, before connecting: a heartbeat left by the previous run must not make this one
// look healthy.
export const clearHeartbeat = () => rmSync(HEARTBEAT_FILE, { force: true });

export const startHeartbeat = (isAlive: () => boolean): (() => void) => {
  const log = logger('heartbeat');
  let failing = false;
  const beat = async () => {
    if (!isAlive()) return;
    try {
      await writeFile(HEARTBEAT_FILE, `${Date.now()}\n`);
      failing = false;
    } catch (e) {
      // Once per failure streak, not every interval.
      if (!failing) log.error(`failed to write ${HEARTBEAT_FILE}: ${e instanceof Error ? e.message : String(e)}`);
      failing = true;
    }
  };
  void beat();
  const timer = setInterval(beat, INTERVAL);
  return () => clearInterval(timer);
};
