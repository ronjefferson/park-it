// Official Reddit Devvit Web server entry point for ParkIt.
// Bundled into dist/server/index.cjs and executed on Reddit's managed Node runtime.

import { createServer, getServerPort, context, redis, reddit } from '@devvit/web/server';
import { createParkItApp } from './app.js';

const app = createParkItApp({
  redis,
  reddit,
  getContext: () => context,
  isDevvit: true,
});

const server = createServer(app);
server.on('error', (err) => {
  console.error(`[ParkIt Server] Error: ${err?.stack || err}`);
});

const port = getServerPort();
server.listen(port);
