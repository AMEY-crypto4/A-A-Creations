// Studio server entry point. Listens on 127.0.0.1 only.
//   node server/main.ts          serve the built UI (apps/studio/dist) and the API
//   node server/main.ts --dev    API only; the UI runs on Vite (http://127.0.0.1:5173, proxies /api)
import { createServer } from 'node:http';
import { BIND_HOST, loadDotEnv, resolveConfig } from './config.ts';
import { createApp } from './app.ts';
import { autoBackupDue, backupNow } from './backup.ts';
import { audit } from './audit.ts';

loadDotEnv();
const dev = process.argv.includes('--dev');
const config = resolveConfig({ dev });
const studio = createApp(config);

try {
  if (autoBackupDue(studio.ctx.db, config.backupsDir, config.now())) {
    const b = backupNow(studio.ctx.db, config.backupsDir, config.now());
    audit(studio.ctx.db, new Date(config.now()).toISOString(), { actor: null, action: 'backup_create', targetType: 'backup', details: { file: b.file, mode: 'auto' } });
    console.log(`[studio] automatic backup: ${b.file}`);
  }
} catch (err) {
  console.error('[studio] automatic backup failed:', err);
}

const server = createServer((req, res) => {
  studio.handle(req, res).catch((err: unknown) => {
    console.error('[studio] unhandled error:', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: { code: 'internal', message: 'Something went wrong.' } }));
    }
  });
});
server.requestTimeout = 30_000;
server.headersTimeout = 15_000;

server.listen(config.port, BIND_HOST, () => {
  console.log(`[studio] ${dev ? 'API (dev mode)' : 'Studio'} on http://${BIND_HOST}:${config.port}`);
  console.log(`[studio] data: ${config.dataDir}`);
  if (dev) console.log('[studio] open the UI at http://127.0.0.1:5173 (npx vite in apps/studio)');
});

function shutdown(): void {
  server.close(() => {
    studio.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
