import { createServer } from 'node:http';

import { logger } from './util';

// GET /healthz: 200 while isHealthy() says so, 503 otherwise. For the Docker health check and
// whatever watches the bot; it serves nothing else. PORT, default 3000.
export const startHealthServer = (isHealthy: () => boolean): (() => Promise<void>) => {
  const log = logger('health');
  const port = Number(process.env.PORT || 3000);
  const server = createServer((req, res) => {
    if (req.method !== 'GET' || req.url !== '/healthz') {
      res.writeHead(404).end();
      return;
    }
    const ok = isHealthy();
    res.writeHead(ok ? 200 : 503, { 'Content-Type': 'text/plain' }).end(ok ? 'ok\n' : 'discord not connected\n');
  });
  server.on('error', e => log.error(`health server: ${e.message}`));
  server.listen(port, () => log.info(`health check at http://localhost:${port}/healthz`));
  return () => new Promise(resolve => server.close(() => resolve()));
};
