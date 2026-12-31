import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import pg from 'pg';
import { migrate } from '../service/bootstrap.mjs';
import { applicationApi } from '../service/api.mjs';
import { exerciseAudience } from './team-audience.mjs';
import { exerciseIngest } from './match-ingest.mjs';
import { processNextReview } from '../service/review-media.mjs';
import { exerciseDecision } from './decision-journey.mjs';

test('enroll, recover, revoke, edit and retrieve a private original recording', async (t) => {
  const schema = 'account_' + randomUUID().replaceAll('-', '');
  const pool = new pg.Pool({
    connectionString: process.env.BLINDSIDE_TEST_DATABASE_URL,
    options: '-c search_path=' + schema,
  });
  const storage = await mkdtemp(join(tmpdir(), 'blindside-media-'));
  const messages = new Map();
  let origin;
  const server = createServer((req, res) =>
    applicationApi({
      pool,
      config: { profile: 'verification', storage },
      origin,
      deliver: (msg) => messages.set(msg.id, msg),
    })(req, res),
  );
  t.after(async () => {
    if (server.listening) await new Promise((resolve) => server.close(resolve));
    try {
      await pool.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
    } finally {
      await pool.end();
      await rm(storage, { recursive: true, force: true });
    }
  });
  await pool.query('CREATE SCHEMA ' + schema);
  const client = await pool.connect();
  try {
    await migrate(client);
  } finally {
    client.release();
  }
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  const call = (path, method = 'GET', data, token, headers = {}) =>
    fetch(origin + '/v1/' + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...headers,
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  const email = 'one@example.test';
  async function enter(mail, label) {
    const challenge = await (await call('auth/challenges', 'POST', { email: mail })).json();
    const message = messages.get(challenge.challengeId);
    assert.equal(message.email, mail);
    const data = { ...challenge, code: message.code, deviceLabel: label };
    const confirmed = await call('auth/confirm', 'POST', data);
    assert.equal(confirmed.status, 200);
    assert.equal((await call('auth/confirm', 'POST', data)).status, 401);
    const identity = await confirmed.json();
    assert.equal(identity.token, undefined);
    const cookie = confirmed.headers.getSetCookie().find(value => value.startsWith('blindside_verification='));
    assert.ok(cookie);
    return { ...identity, token: cookie.split(';')[0].slice('blindside_verification='.length) };
  }
  const phone = await enter(email, 'Mobile browser');
  const mailScope = 'mail-' + createHash('sha256').update(email).digest('hex');
  const advanceResendClock = () => pool.query("UPDATE login_limits SET last_request_at = now() - interval '61 seconds' WHERE scope=$1", [mailScope]);
  const blocked = await call('auth/challenges', 'POST', { email: email.toUpperCase() });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  assert.equal(messages.size, 1);
  const resendEmail = 'resend@example.test';
  const resendScope = 'mail-' + createHash('sha256').update(resendEmail).digest('hex');
  const requestResend = () => call('auth/challenges', 'POST', { email: resendEmail });
  const simultaneous = await Promise.all([requestResend(), requestResend()]);
  assert.deepEqual(simultaneous.map(response => response.status).sort(), [202, 429]);
  assert.equal(messages.size, 2);
  // Five codes have already been sent in this window and the last cooldown has elapsed.
  await pool.query("UPDATE login_limits SET hits=5, last_request_at=now()-interval '1 minute' WHERE scope=$1", [resendScope]);
  const sixth = await requestResend();
  assert.equal(sixth.status, 202);
  assert.ok(Number(sixth.headers.get('retry-after')) > 60);
  assert.equal((await requestResend()).status, 429);
  assert.equal(messages.size, 3);
  await pool.query("UPDATE login_limits SET started_at=now()-interval '16 minutes', last_request_at=now()-interval '2 minutes' WHERE scope=$1", [resendScope]);
  assert.equal((await requestResend()).status, 202);
  await advanceResendClock();
  const second = await enter(email, 'Desktop browser');
  assert.equal(phone.accountId, second.accountId);
  const other = await enter('two@example.test', 'Web');
  const teamCommand = {name:'Sunday squad',operationId:randomUUID()};
  const team = await (await call('workspaces','POST',teamCommand,phone.token)).json();
  assert.equal(team.role,'manager');
  assert.deepEqual(await (await call('workspaces','POST',teamCommand,phone.token)).json(),team);
  assert.equal((await (await call('workspaces','GET',undefined,second.token)).json()).length,2);
  assert.equal((await (await call('workspaces','GET',undefined,other.token)).json()).length,1);
  const roster = 'workspaces/' + team.id + '/roster';
  const teamOffer = {action:'invite',email:'two@example.test',role:'player',position:'wing',season:'Winter'};
  const offered = await (await call(roster,'POST',teamOffer,phone.token)).json();
  assert.equal((await call('team-offers/'+offered.id+'/accept','POST',{},phone.token)).status,404);
  assert.equal((await call('team-offers/'+offered.id+'/accept','POST',{},other.token)).status,200);
  assert.equal((await (await call(roster,'GET',undefined,other.token)).json()).length,2);
  const club = await (await call('workspaces','POST',{name:'Evening squad',operationId:randomUUID()},phone.token)).json();
  const clubRoster = 'workspaces/' + club.id + '/roster';
  const offer2 = await (await call(clubRoster,'POST',{...teamOffer,role:'coach'},phone.token)).json();
  await call('team-offers/'+offer2.id+'/accept','POST',{},other.token);
  const roles = await (await call('workspaces','GET',undefined,other.token)).json();
  assert.equal(roles.find(space=>space.id===club.id).role,'coach');
  assert.equal(roles.find(space=>space.id===team.id).role,'player');
  assert.equal((await call(roster,'POST',{action:'transfer',memberId:other.accountId},phone.token)).status,200);
  assert.equal((await call(roster,'POST',teamOffer,phone.token)).status,404);
  assert.equal((await call('workspaces','POST',teamCommand,phone.token)).status,409);
  assert.equal((await call(roster,'POST',{action:'remove',memberId:phone.accountId},other.token)).status,200);
  assert.equal((await call(roster,'GET',undefined,phone.token)).status,404);
  const tick=(token,action,revision,extra={})=>call('timer','POST',{id:randomUUID(),action,revision,...extra},token);
  assert.equal((await tick(phone.token,'start',0,{seconds:60})).status,200);
  assert.equal((await tick(second.token,'pause',1)).status,409);
  assert.equal((await tick(second.token,'takeover',1,{confirm:true})).status,200);
  assert.equal((await tick(second.token,'pause',2)).status,200);
  assert.equal((await tick(second.token,'finish',3)).status,200);
  const inbox=await (await call('schedule','GET',undefined,phone.token)).json();
  const reminder=(await (await call('reminders','GET',undefined,phone.token)).json());assert.equal(reminder.device,null);
  await call('device-events','POST',{kind:'N11',entity:randomUUID(),clear:false},phone.token);
  await pool.query("INSERT INTO reminder_devices(device_id,owner_id,channel,target,classes,zone,quiet_start,quiet_end) VALUES($1,$2,'web','{}',ARRAY['N11'],'UTC',0,0)",[phone.deviceId,phone.accountId]);
  const {dispatchReminder}=await import('../service/notifications.mjs');let deliveries=0;
  await dispatchReminder(pool,async()=>{deliveries++;return 'synthetic-transport';});
  await pool.query('UPDATE reminder_devices SET next_check=now() WHERE device_id=$1',[phone.deviceId]);
  await dispatchReminder(pool,async()=>{deliveries++;});assert.equal(deliveries,1);
  assert.equal(inbox.timer.state,'finished');assert.ok(inbox.events.some(e=>e.kind==='N09'));
  const payload = JSON.parse(await readFile('contracts/fixtures/create-session.json'));
  const crossed = await call('sessions', 'POST', payload, other.token, {
    'X-Expected-Account': phone.accountId,
  });
  assert.equal(crossed.status, 409);
  assert.deepEqual(await (await call('sessions', 'GET', undefined, other.token)).json(), []);
  const created = await (await call('sessions', 'POST', payload, phone.token)).json();
  const padding = 'x'.repeat(1024 * 1024);
  const oversized = await call('sessions', 'POST', { padding }, phone.token);
  assert.equal(oversized.status, 413);
  const chunked = await fetch(origin + '/v1/sessions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + phone.token, 'Content-Type': 'application/json' },
    body: Readable.from([padding, 'x']),
    duplex: 'half',
  });
  assert.equal(chunked.status, 413);
  const id = created.sessionId;
  const invitation = { sessionId: id, email: 'two@example.test', operationId: randomUUID() };
  const invited = await (await call('invitations', 'POST', invitation, phone.token)).json();
  assert.ok(invited.id);
  assert.deepEqual(await (await call('invitations', 'POST', invitation, phone.token)).json(), invited);
  const claim = 'invitations/' + invited.id + '/claim';
  assert.equal((await call(claim, 'POST', {}, phone.token)).status, 404);
  const claimed = await (await call(claim,'POST',{},other.token)).json();
  assert.equal(claimed.purpose,'contribute');
  assert.equal((await call(claim,'POST',{},other.token)).status,404);
  const contribution = 'contributions/'+claimed.receipt;
  const cameraFixture = await readFile('tests/fixtures/training-pass.mp4');
  const sendAngle = () => fetch(origin+'/v1/'+contribution+'/movie',{
    method:'PUT',headers:{Authorization:'Bearer '+other.token},body:cameraFixture});
  assert.equal((await sendAngle()).status,404);
  const terms = {purpose:'private-training',audience:'session-host',adultConfirmed:true,
    participants:'Synthetic adults fixture',venue:'Generated pitch',audio:false,startMs:1000,endMs:3000,
    expiresAt:new Date(Date.now()+86400000).toISOString()};
  assert.equal((await call(contribution,'POST',{action:'consent',terms,sessionId:randomUUID()},other.token)).status,409);
  assert.equal((await call(contribution,'POST',{action:'consent',terms,sessionId:id},other.token)).status,200);
  assert.equal((await sendAngle()).status,200);
  assert.equal((await sendAngle()).status,200);
  const preview = await call(contribution+'/movie','GET',undefined,phone.token);
  assert.equal(preview.status,200);
  const movie = Buffer.from(await preview.arrayBuffer());
  assert.equal(movie.toString('ascii',4,8),'ftyp');
  assert.notDeepEqual(movie,cameraFixture);
  assert.equal((await call(contribution,'POST',{action:'accept'},phone.token)).status,200);
  assert.equal((await call('sources/'+claimed.receipt,'GET',undefined,phone.token)).status,200);
  const job=await (await call('review-jobs','POST',{sourceId:claimed.receipt},phone.token)).json();
  assert.equal(job.state,'queued');
  assert.equal((await call(contribution,'POST',{action:'shorten',expiresAt:new Date(Date.now()-100).toISOString()},other.token)).status,200);
  await processNextReview(pool,storage);
  assert.equal((await pool.query('SELECT state FROM review_jobs WHERE id=$1',[job.id])).rows[0].state,'blocked');
  assert.equal((await call('sources/'+claimed.receipt,'GET',undefined,phone.token)).status,404);
  assert.equal((await call(contribution,'POST',{action:'withdraw'},other.token)).status,200);
  assert.equal((await pool.query('SELECT private_movie FROM camera_contributions WHERE id=$1',[claimed.receipt])).rows[0].private_movie,null);
  await pool.query("UPDATE session_invitations SET expires_at = now() - interval '1 second' WHERE id=$1", [
    invited.id,
  ]);
  assert.equal((await call(claim, 'POST', {}, other.token)).status, 404);
  assert.equal((await call('sessions/' + id, 'GET', undefined, other.token)).status, 404);
  const clip = await readFile('tests/fixtures/training-pass.mp4');
  await exerciseIngest({call,origin,id,phone,other,clip});
  if(process.env.BLINDSIDE_LONG_TEST_MOVIE) {
    const {longUpload}=await import('./long-upload.mjs');
    await longUpload({path:process.env.BLINDSIDE_LONG_TEST_MOVIE,origin,call,phone,id,team:club.id,teammate:other});
  }
  const uploadId = randomUUID();
  const upload = () =>
    fetch(origin + '/v1/sessions/' + id + '/sources', {
      method: 'POST',
      body: clip,
      headers: {
        Authorization: 'Bearer ' + phone.token,
        'Content-Type': 'video/mp4',
        'Idempotency-Key': uploadId,
        'X-Footage-Grant': 'private-owner',
      },
    });
  const first = await upload();
  assert.equal(first.status, 200);
  const attached = await first.json();
  await exerciseDecision({call,source:attached.id,phone,other});
  const library=await (await call('library','GET',undefined,phone.token)).json();
  assert.ok(library.films.some(f=>f.sourceId===attached.id));assert.ok(library.marks.length>0);
  const sample=await (await call('sources/'+attached.id+'/frames','GET',undefined,phone.token)).json();
  assert.equal(sample.frames.length,6);assert.ok(sample.frames.every(f=>f.image.length>100));
  const suggestions=await (await call('sources/'+attached.id+'/suggestions','GET',undefined,phone.token)).json();assert.ok(suggestions.length);
  const cue=suggestions[0],proposal={id:randomUUID(),markId:cue.markId,revision:cue.revision,startMs:0,endMs:2000,rejected:false};
  assert.equal((await call('sources/'+attached.id+'/suggestions','POST',proposal,phone.token)).status,200);
  assert.equal((await call('sources/'+attached.id+'/suggestions','POST',{...proposal,revision:'stale'},phone.token)).status,409);
  const {prepareNext}=await import('../service/preparation.mjs');
  const schedule={action:'schedule',enabled:true,runtime:'local',nextRun:new Date().toISOString()};
  assert.equal((await call('preparation','POST',schedule,phone.token)).status,200);
  assert.equal(await prepareNext(pool),true);
  const plan=await (await call('preparation','GET',undefined,phone.token)).json();
  assert.equal(plan.state,'ready');assert.equal(plan.decisions.length,1);
  assert.equal((await (await call('preparation','GET',undefined,other.token)).json()).decisions.length,0);
  await call('preparation','POST',{action:'dismiss',id:plan.decisions[0].id},phone.token);
  assert.deepEqual((await (await call('preparation','GET',undefined,phone.token)).json()).decisions,[]);
  assert.equal(await prepareNext(pool),false);
  await exerciseAudience({pool,call,host:phone,team:club.id,source:attached.id,terms});
  const prepared=await (await call('review-jobs','POST',{sourceId:attached.id},phone.token)).json();
  assert.equal(await processNextReview(pool,storage),true);
  const indexed=await (await call('review-jobs/'+prepared.id,'GET',undefined,phone.token)).json();
  assert.equal(indexed.sessionId,id);
  assert.equal(indexed.durationMs,6000);
  assert.equal((await call('review-jobs/'+prepared.id,'GET',undefined,other.token)).status,404);
  assert.equal(indexed.state,'ready');
  const showcasePath='showcase/movie.mp4';
  const selection=join(storage,'project-showcase.json');
  assert.equal((await call(showcasePath,'GET')).status,404);
  await writeFile(selection,JSON.stringify({job:prepared.id,version:randomUUID()}));
  assert.equal((await call(showcasePath,'GET')).status,404);
  await writeFile(selection,JSON.stringify({job:prepared.id,version:indexed.version}));
  const featured=await call(showcasePath,'GET');
  assert.equal(featured.status,200);
  const ownerCopy=await call('review-jobs/'+prepared.id+'/720.mp4','GET',undefined,phone.token);
  assert.deepEqual(Buffer.from(await featured.arrayBuffer()),Buffer.from(await ownerCopy.arrayBuffer()));
  await rm(selection);
  assert.equal((await call(showcasePath,'GET')).status,404);
  const frames=(await (await call('review-jobs/'+prepared.id+'/frames.txt','GET',undefined,phone.token)).text()).trim().split('\n');
  assert.equal(frames.length,Number(indexed.frameCount));
  for(const asset of ['360.mp4','720.mp4']) assert.equal((await call('review-jobs/'+prepared.id+'/'+asset,'GET',undefined,phone.token)).status,200);
  const object = join(storage, 'originals', phone.accountId, createHash('sha256').update(clip).digest('hex'));
  await rm(object);
  assert.deepEqual(await (await upload()).json(), attached);
  const read = await call('sources/' + attached.id, 'GET', undefined, second.token);
  assert.deepEqual(Buffer.from(await read.arrayBuffer()), clip);
  const part = await call('sources/' + attached.id, 'GET', undefined, second.token, { Range: 'bytes=4-7' });
  assert.equal(part.status, 206);
  assert.equal(await part.text(), 'ftyp');
  assert.equal((await call('sources/' + attached.id, 'GET', undefined, other.token)).status, 404);
  const edit = {
    ...payload,
    operationId: randomUUID(),
    baseRevision: 1,
    draft: { ...payload.draft, title: 'Thursday review' },
  };
  const receipt = await (await call('sessions/' + id, 'PATCH', edit, second.token)).json();
  assert.equal(receipt.revision, 2);
  assert.deepEqual(await (await call('sessions/' + id, 'PATCH', edit, phone.token)).json(), receipt);
  assert.equal(
    (await call('sessions/' + id, 'PATCH', { ...edit, operationId: randomUUID() }, phone.token)).status,
    409,
  );
  assert.equal(
    (await (await call('sessions/' + id, 'GET', undefined, phone.token)).json()).draft.title,
    'Thursday review',
  );
  assert.equal((await call('devices/' + phone.deviceId, 'DELETE', undefined, second.token)).status, 200);
  assert.equal((await call('me', 'GET', undefined, phone.token)).status, 401);
  assert.equal((await call('auth/signout', 'POST', {}, second.token)).status, 200);
  assert.equal((await call('sessions', 'GET', undefined, second.token)).status, 401);
  await advanceResendClock();
  const recovered = await enter(email, 'Replacement phone');
  assert.equal((await (await call('sessions', 'GET', undefined, recovered.token)).json())[0].id, id);
  const report=await call('support','POST',{kind:'withdrawal',reference:attached.id,description:'Synthetic nonmember report',email:''});
  assert.equal(report.status,201);
  assert.equal((await call('sources/'+attached.id,'GET',undefined,recovered.token)).status,404);
  assert.equal((await call('review-jobs/'+prepared.id+'/360.mp4','GET',undefined,recovered.token)).status,404);
  const history=await (await call('account/history','GET',undefined,recovered.token)).json();assert.equal(history.sessions.length,1);
  await pool.query('DELETE FROM team_memberships WHERE workspace_id IN (SELECT id FROM team_workspaces WHERE manager_id=$1) AND account_id<>$1',[phone.accountId]);
  const restore=process.env.BLINDSIDE_RESTORE_TEST==='1'?await (await import('./restore-rehearsal.mjs')).backupForRehearsal({pool,schema,storage,owner:phone.accountId,digest:createHash('sha256').update(clip).digest('hex')}):null;
  const deletion=await call('account/close','POST',{confirm:'DELETE',email},recovered.token);assert.equal(deletion.status,200);
  if(restore)await restore();
  assert.equal((await call('me','GET',undefined,recovered.token)).status,401);
  assert.equal((await call('me','GET',undefined,other.token)).status,200);
  const {reconcileRemovals}=await import('../service/removal.mjs');
  await pool.query('INSERT INTO accounts(id,email) VALUES($1,$2)',[phone.accountId,email]);
  await reconcileRemovals(pool,storage);
  assert.equal((await pool.query('SELECT 1 FROM accounts WHERE id=$1',[phone.accountId])).rowCount,0);
  await assert.rejects(readFile(object),{code:'ENOENT'});
});
