import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtinModules } from 'node:module';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const nodeBuiltins = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
]);

export default defineConfig({
  ssr: {
    noExternal: true,
    target: 'node',
  },
  build: {
    ssr: path.resolve(__dirname, 'src/server/index.js'),
    outDir: 'dist/server',
    emptyOutDir: true,
    target: 'node22',
    minify: false,
    rollupOptions: {
      external: (id) => nodeBuiltins.has(id),
      output: {
        format: 'cjs',
        entryFileNames: 'index.cjs',
        inlineDynamicImports: true,
      },
    },
  },
});
