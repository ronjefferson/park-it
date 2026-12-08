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
