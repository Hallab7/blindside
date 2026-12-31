import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { withMediaScratch } from '../service/hosted-media.mjs';
import { environment, hostedReviewer } from '../service/environment.mjs';
import { openEnvironment } from '../service/bootstrap.mjs';
import { createSession } from '../service/sessions.mjs';
import { attachClip } from '../service/workspace.mjs';
import { publishLesson } from '../service/lessons.mjs';
import { transaction } from '../service/transaction.mjs';

const config = process.env.BLINDSIDE_ENV === 'hosted' ? hostedReviewer() : environment();
const [movie, specFile] = process.argv.slice(2);
if (config.profile !== 'reviewer' || !movie || !specFile) {
  throw new Error('Use the reviewer environment with a permitted MP4 file and a decision JSON file.');
}
if ((await stat(movie)).size > 32 * 1024 ** 2) throw new Error('Choose a review copy up to 32 MiB.');
const {question, options, outcome, startMs, cutMs, endMs} = JSON.parse(await readFile(specFile, 'utf8'));
const bytes = await readFile(movie);
const digest = createHash('sha256').update(bytes).digest('hex');
function stableId(key) {
  const hex = createHash('sha256').update(digest + '/' + key).digest('hex');
  return [hex.slice(0,8),hex.slice(8,12),'8'+hex.slice(13,16),'a'+hex.slice(17,20),hex.slice(20,32)].join('-');
}
const pool = await openEnvironment(config);
try {
  const owner = 'eab31be0-b78e-4cdd-8f71-000000000001';
  await pool.query('INSERT INTO accounts(id,email) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',[owner,'exercise-author@sandbox.invalid']);
  const session = await createSession(pool, owner, {schemaVersion:1,operationId:stableId('session'),baseRevision:0,
    draft:{title:'Match footage rehearsal',schedule:{localDate:'2026-01-01',localTime:'12:00:00',timeZone:'UTC'},markers:[]}});
  const source = await attachClip(pool,config.storage,owner,session.receipt.sessionId,stableId('source'),'video/mp4',bytes);
  const decision = {sourceId:source.id,question,options,outcome,startMs,cutMs,endMs,reviewedPrompt:true};
  const id = stableId(JSON.stringify(decision));
  await withMediaScratch(() => publishLesson(pool,config.storage,owner,{...decision,id}));
  await transaction(pool, async db=>{
    await db.query('INSERT INTO reviewer_exercise VALUES(true,$1) ON CONFLICT(singleton) DO UPDATE SET lesson_id=excluded.lesson_id',[id]);
    await db.query('DELETE FROM accounts a USING reviewer_guests g WHERE a.id=g.account_id AND g.lesson_id<>$1',[id]);
  });
  console.log(id);
} finally { await pool.end(); }
