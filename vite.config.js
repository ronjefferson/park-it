import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { createParkItApp } from './src/server/app.js';
import { LocalRedisStore } from './src/server/localRedis.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parkItLocalBackendPlugin() {
  let apiApp = null;
  const ensureApiApp = () => {
    if (!apiApp) {
      const dbPath = path.join(__dirname, '.parkit-local-db.json');
      const redis = new LocalRedisStore(dbPath);
      apiApp = createParkItApp({ redis, reddit: null, isDevvit: false });
    }
    return apiApp;
  };

  const mountMiddleware = (server) => {
    const app = ensureApiApp();
    server.middlewares.use((req, res, next) => {
      if (req.url && (req.url.startsWith('/api/') || req.url.startsWith('/internal/'))) {
        return app(req, res, next);
      }
      return next();
    });
  };

  return {
    name: 'parkit-local-backend',
    configureServer: mountMiddleware,
    configurePreviewServer: mountMiddleware,
  };
}

export default defineConfig({
  plugins: [parkItLocalBackendPlugin()],
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
    sourcemap: false,
  },
});
