import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { environment } from '../service/environment.mjs';
import { openEnvironment } from '../service/bootstrap.mjs';
import { withMediaScratch } from '../service/hosted-media.mjs';
import { beginUpload, putPart, finishUpload, uploadStatus, partSize } from '../service/uploads.mjs';
import { privateClip } from '../service/workspace.mjs';
import { createSession } from '../service/sessions.mjs';
import { enqueueReview, processNextReview, reviewAsset } from '../service/review-media.mjs';

async function collect(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

test('hosted web and worker share persisted originals, upload parts and playable reviews', async t => {
  const admin = new pg.Client({connectionString:process.env.BLINDSIDE_TEST_DATABASE_URL});
  const schema = 'hosted_' + randomUUID().replaceAll('-', '');
  await admin.connect();
  await admin.query('CREATE SCHEMA ' + schema);
  const url = new URL(process.env.BLINDSIDE_TEST_DATABASE_URL);
  url.searchParams.set('options', '-c search_path=' + schema);
  const config = environment({BLINDSIDE_ENV:'hosted', DATABASE_URL:url.href, VERCEL_ENV:'preview'});
  const pools = [];
  t.after(async () => {
    for (const pool of pools) await pool.end();
    await admin.query('DROP SCHEMA ' + schema + ' CASCADE');
    await admin.end();
  });
  const web = await openEnvironment(config);
  pools.push(web);
  await assert.rejects(openEnvironment({...config, deploymentScope:'blindside/production'}), /separate database/);
  const worker = await openEnvironment(config);
  pools.push(worker);
  const owner = randomUUID();
  await web.query('INSERT INTO accounts VALUES($1,$2)', [owner, owner + '@example.test']);
  const command = JSON.parse(await readFile('contracts/fixtures/create-session.json','utf8'));
  const session = await createSession(web, owner, command);
  const clip = await readFile('tests/fixtures/training-pass.mp4');
  const padding = Buffer.alloc(partSize);
  padding.writeUInt32BE(partSize);
  padding.write('free', 4);
  const movie = Buffer.concat([clip, padding]);
  const {id} = await beginUpload(web, owner, {sessionId:session.receipt.sessionId, operationId:randomUUID(), privateReview:true, bytes:movie.length, name:'exercise.mp4'});
  for (let offset=0; offset<movie.length; offset+=partSize) {
    const bytes = movie.subarray(offset, offset+partSize);
    await putPart(offset ? worker : web, config.storage, owner, id, offset / partSize, createHash('sha256').update(bytes).digest('hex'), bytes);
  }
  assert.equal((await uploadStatus(worker, owner, id)).parts.length, 2);
  const {sourceId} = await finishUpload(worker, config.storage, owner, id);
  const original = await privateClip(web, config.storage, owner, sourceId, false);
  assert.deepEqual(await collect(original.stream(partSize - 4, partSize + 3)), movie.subarray(partSize - 4, partSize + 4));
  const job = await enqueueReview(web, owner, sourceId);
  assert.equal(await withMediaScratch(() => processNextReview(worker, config.storage)), true);
  const result = await reviewAsset(web, config.storage, owner, job.id);
  assert.equal(result.state, 'ready');
  const rendered = await reviewAsset(web, config.storage, owner, job.id, '720.mp4');
  assert.equal((await collect(rendered.stream(4,7))).toString(), 'ftyp');
  await assert.rejects(reviewAsset(web, config.storage, randomUUID(), job.id, '720.mp4'), {status:404});
});
