import { defineConfig, type Plugin } from 'vite';
import { fillPreview, GameServer, originOf } from './src/server/app';

/** Runs the real rooms inside `npm run dev`. */
const rooms = (): Plugin => ({
  name: 'rooms',
  configureServer(dev) {
    const game = new GameServer();
    dev.httpServer?.on('upgrade', (req, socket, head) => { game.upgrade(req, socket as import('node:stream').Duplex, head); });
    dev.httpServer?.on('close', () => game.stop());
    dev.middlewares.use((req, res, next) => { if (!game.http(req, res)) next(); });
  },
  transformIndexHtml(html, ctx) { return ctx.server ? fillPreview(html, ctx.originalUrl ?? '/', originOf({ headers: { host: `localhost:${ctx.server.config.server.port}` } } as never)) : html; },
});

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [rooms()],
  publicDir: isSsrBuild ? false : 'public',
  build: isSsrBuild ? { outDir: 'dist/server', target: 'node22' } : { outDir: 'dist/client', assetsInlineLimit: 0 },
  server: { host: true },
}));
