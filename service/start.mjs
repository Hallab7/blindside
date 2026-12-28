import { createServer } from 'node:http';
import { resolve } from 'node:path';
import next from 'next';
import { environment } from './environment.mjs';
import { openEnvironment } from './bootstrap.mjs';
import { codeDelivery } from './delivery.mjs';
import { applicationApi } from './api.mjs';

const config = environment();
process.env.BLINDSIDE_PORT = String(config.port);
const origin = process.env.BLINDSIDE_ORIGIN ?? 'http://127.0.0.1:' + config.port;
const deliver = codeDelivery(config);
const pool = await openEnvironment(config);
const app = next({
  dev: process.argv.includes('--dev'),
  dir: resolve('clients/web'),
  hostname: '127.0.0.1',
  port: config.port,
});
await app.prepare();
const page = app.getRequestHandler();
const api = applicationApi({ pool, config, deliver, origin });
const server = createServer((req, res) => (req.url.startsWith('/v1/') ? api(req, res) : page(req, res)));
server.listen(config.port, '127.0.0.1', () =>
  console.log('Blindside ' + config.profile + ' ready at ' + origin),
);
async function stop() {
  server.close(async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  });
}
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
