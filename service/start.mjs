import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import next from 'next';
import { environment } from './environment.mjs';
import { openEnvironment } from './bootstrap.mjs';
import { codeDelivery } from './delivery.mjs';
import { applicationApi } from './api.mjs';
import { localTrial } from './local-trial.mjs';

const config = environment();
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
const origin = process.env.BLINDSIDE_ORIGIN ?? 'http://127.0.0.1:' + config.port;
const deliver = config.profile==='reviewer' && process.env.BLINDSIDE_TRIAL_ONLY==='1' ?
  async()=>{throw new Error('Email sign-in is unavailable in the isolated trial.');} : codeDelivery(config);
const pool = await openEnvironment(config);
const {reconcileRemovals}=await import('./removal.mjs');
await reconcileRemovals(pool,config.storage);
const {expireUploads}=await import('./uploads.mjs');
const {processNextReview,purgeRevokedReviews}=await import('./review-media.mjs');
const {prepareNext}=await import('./preparation.mjs');
const {dispatchReminder}=await import('./notifications.mjs');
let reminderBusy=false;
const reminderTimer=setInterval(async()=>{if(reminderBusy)return;reminderBusy=true;try{await dispatchReminder(pool);}catch{console.error('Reminder state could not be updated.');}finally{reminderBusy=false;}},10000);
reminderTimer.unref();
let workerBusy=false;
const worker=setInterval(async()=>{
  if(workerBusy) return;
  workerBusy=true;
  try{await Promise.all([processNextReview(pool,config.storage),prepareNext(pool)]);}
  catch {console.error('Media worker will retry.');}
  finally{workerBusy=false;}
},3000);
worker.unref();
async function cleanupExpired() {
  await expireUploads(pool,config.storage);
  await purgeRevokedReviews(pool,config.storage);
  await pool.query("UPDATE camera_contributions SET state='withdrawn',private_movie=NULL WHERE private_movie IS NOT NULL AND expires_at<=now()");
  await pool.query('UPDATE team_reviews SET movie=NULL WHERE movie IS NOT NULL AND expires_at<=now()');
}
await cleanupExpired();
const cleanupTimer=setInterval(()=>cleanupExpired().catch(()=>console.error('Expired media cleanup will retry.')),3600000);
cleanupTimer.unref();
const app = next({
  dev: process.argv.includes('--dev'),
  dir: resolve('clients/web'),
  hostname: '127.0.0.1',
  port: config.port,
});
await app.prepare();
const page = app.getRequestHandler();
const api = applicationApi({ pool, config, deliver, origin });
const trial = await localTrial(config,pool,origin);
const server = createServer((req, res) => {
  if (trial && req.url.startsWith('/trial-api/')) return trial.handle(req,res);
  if (req.url === '/training-pass.mp4') req.url='/v1/showcase/movie.mp4';
  if (req.url === '/training-frame.png') req.url='/v1/showcase/poster.jpg';
  return req.url.startsWith('/v1/') ? api(req,res) : page(req,res);
});
server.listen(config.port, '127.0.0.1', () =>
  console.log('Blindside ' + config.profile + ' ready at ' + origin),
);
async function stop() {
  server.close(async () => {
    await app.close();
    await trial?.close();
    await pool.end();
    process.exit(0);
  });
}
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
