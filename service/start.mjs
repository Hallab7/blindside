import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import next from 'next';
import { environment } from './environment.mjs';
import { openEnvironment } from './bootstrap.mjs';
import { codeDelivery } from './delivery.mjs';
import { applicationApi } from './api.mjs';
import { withMediaScratch } from './hosted-media.mjs';
import { startWorkers } from './workers.mjs';
import { localTrial } from './local-trial.mjs';

const hosted = process.env.BLINDSIDE_ENV === 'hosted';
const workerOnly = process.argv.includes('--worker');
const awaitingSetup = hosted && !workerOnly &&
  (!process.env.DATABASE_URL || !process.env.BLINDSIDE_SMTP_HOST || !process.env.BLINDSIDE_MAIL_FROM);
const config = awaitingSetup ? { profile:'hosted', port:Number(process.env.PORT || 80) } : environment();
if (['development', 'verification'].includes(config.profile) && !process.env.BLINDSIDE_PROJECT_REVIEW) {
  try {
    process.env.BLINDSIDE_PROJECT_REVIEW = (
      await readFile(resolve(config.storage, 'project-review.txt'), 'utf8')
    ).trim();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
process.env.BLINDSIDE_PORT = String(config.port);
const deploymentHosts = [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean);
const origin = process.env.BLINDSIDE_ORIGIN || (hosted ? 'https://' + (deploymentHosts[0] || 'localhost') : 'http://127.0.0.1:' + config.port);
const allowedOrigins = new Set([origin, ...deploymentHosts.map(host => 'https://' + host)]);
const deliver = config.profile==='reviewer' && process.env.BLINDSIDE_TRIAL_ONLY==='1' ?
  async()=>{throw new Error('Email sign-in is unavailable in the isolated trial.');} : awaitingSetup ? null : codeDelivery(config);
const pool = awaitingSetup ? null : await openEnvironment(config);
const stopWorkers = pool && (workerOnly || !pool.hostedMedia) ? await startWorkers(pool, config) : null;
if (workerOnly) {
  console.log('Blindside media worker ready');
  const stop = async () => {
    await stopWorkers();
    await pool.end();
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
} else {
  await serve();
}

async function serve() {
  const app = next({
    dev: process.argv.includes('--dev'),
    dir: resolve('clients/web'),
    hostname: '127.0.0.1',
    port: config.port,
  });
  await app.prepare();
  const page = app.getRequestHandler();
  const api = pool && applicationApi({ pool, config, deliver, origin, allowedOrigins });
  const trial = pool && await localTrial(config,pool,origin,allowedOrigins);
  const server = createServer((req, res) => {
    if (trial && req.url.startsWith('/trial-api/')) return trial.handle(req,res);
    if (req.url === '/training-pass.mp4') req.url='/v1/showcase/movie.mp4';
    if (req.url === '/training-frame.png') req.url='/v1/showcase/poster.jpg';
    if (awaitingSetup && (req.url.startsWith('/v1/') || req.url.startsWith('/trial-api/'))) {
      res.writeHead(req.url.startsWith('/v1/showcase') ? 404 : 503, { 'Content-Type':'application/json', 'Cache-Control':'no-store' });
      return res.end(JSON.stringify({code:'unavailable'}));
    }
    if (!req.url.startsWith('/v1/')) return page(req,res);
    if (!hosted) return api(req,res);
    withMediaScratch(() => api(req,res)).catch(() => {
      if (!res.headersSent) res.writeHead(503);
      res.end();
    });
  });
  server.listen(config.port, hosted ? '0.0.0.0' : '127.0.0.1', () =>
    console.log('Blindside ' + config.profile + ' ready at ' + origin),
  );
  async function stop() {
    server.close(async () => {
      await stopWorkers?.();
      await app.close();
      await trial?.close();
      await pool?.end();
      process.exit(0);
    });
  }
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}
