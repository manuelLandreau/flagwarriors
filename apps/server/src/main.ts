import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';

const port = Number(process.env.PORT ?? 3000);
const clientDir = process.env.CLIENT_DIR ?? fileURLToPath(new URL('../../client/dist', import.meta.url));

const { httpServer, io } = createApp({ clientDir, corsOrigin: process.env.CORS_ORIGIN });

httpServer.listen(port, () => {
  console.log(`Flagwarriors server listening on http://localhost:${port}`);
});

function shutdown() {
  io.close();
  httpServer.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
