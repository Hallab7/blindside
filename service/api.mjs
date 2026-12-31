import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { RequestProblem } from '../src/contracts.mjs';
import { issueInvitation, claimInvitation } from './invitations.mjs';
import { workspaces, createTeamWorkspace } from './workspaces.mjs';
import { roster, offers, joinTeam, manageTeam } from './teams.mjs';
import { cameraList, cameraAction, cameraUpload, cameraPreview } from './contributions.mjs';
import { attachmentBody, finishAttachment, stageAttachment } from './attachment-parts.mjs';
import { readBody, readJson } from './http.mjs';
import {practiceHome,updatePractice,assignmentStatus,assignmentSummary,respondAssignment,feedback} from './practice.mjs';
import {preparation,changePreparation} from './preparation.mjs';
import {boxPart,boxWrite,transcribe,availablePartners} from './partners.mjs';
import {checkpoint,rehearsalPack,syncReflection} from './continuity.mjs';
import {timer,scheduleHome,saveSchedule,inboxAction} from './schedule.mjs';
import {fileReport} from './support.mjs';
import {reminderSettings,noteDeviceEvent} from './notifications.mjs';
import {library,updateLibrary,sampleFrames,momentSuggestions,editMoment} from './library.mjs';
import {beginTrial,activeTrial} from './reviewer.mjs';
import {accountHistory,closeAccount,rememberWithdrawal} from './removal.mjs';
import {exportLesson} from './lesson-export.mjs';
import { availableReviews, publishTeamReview, reviewMovie, withdrawReview } from './team-reviews.mjs';
import { createSession } from './sessions.mjs';
import { matchTimeline, changeTimeline } from './match.mjs';
import {lessonsFor,lessonDetail,publishLesson,lessonMovie,answerLesson,reflect,drawings,drawingHistory,revealSkipped} from './lessons.mjs';
import { mapsFor,saveAlignment,audioProposal } from './alignments.mjs';
import { enqueueReview, processNextReview, reviewAsset } from './review-media.mjs';
import { showcaseAsset } from './project-showcase.mjs';
import { beginUpload, uploadStatus, putPart, finishUpload, partSize } from './uploads.mjs';
import { requestCode, confirmCode, currentDevice, devices, revokeDevice } from './identity.mjs';
import { nextNotebookTask } from './next-task.mjs';
import { listSessions, getSession, editSession, attachClip, privateClip } from './workspace.mjs';

function presentedToken(req, name) {
  if (req.headers.authorization) return /^Bearer ([\w-]+)$/.exec(req.headers.authorization)?.[1];
  return req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(name + '='))
    ?.slice(name.length + 1);
}

async function serveClip(req, res, clip) {
  const headers = {
    'Content-Type': clip.type,
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
  };
  let start = 0,
    end = clip.size - 1;
  if (req.headers.range) {
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (range && range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(Number(range[2]), end);
    } else if (range && range[2]) start = Math.max(0, clip.size - Number(range[2]));
    else start = clip.size;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + clip.size });
      res.end();
      return;
    }
    headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + clip.size;
  }
  res.writeHead(req.headers.range ? 206 : 200, { ...headers, 'Content-Length': end - start + 1 });
  if(req.method==='HEAD'){res.end();return;}
  if (clip.stream) await pipeline(clip.stream(start, end), res);
  else if (clip.bytes) res.end(clip.bytes.subarray(start,end+1));
  else await pipeline(createReadStream(clip.path, { start, end }), res);
}

export function applicationApi({ pool, config, deliver, origin, allowedOrigins = new Set([origin]) }) {
  const cookie = 'blindside_' + config.profile;
  const secure = new URL(origin).protocol === 'https:' ? '; Secure' : '';
  const sessionCookie = (token, seconds) =>
    cookie + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + seconds + secure;
  return async (req, res) => {
    const path = req.url.split('?')[0];
    const method = req.method;
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (method !== 'GET' && req.headers.origin && !allowedOrigins.has(req.headers.origin))
        throw new RequestProblem('unavailable', 403);
      if (['GET','HEAD'].includes(method) && (path === '/v1/showcase/movie.mp4' || path === '/v1/showcase/poster.jpg')) {
        return await serveClip(req, res, await showcaseAsset(pool, config, path.endsWith('.mp4') ? 'movie' : 'poster'));
      }
      if (path === '/v1/showcase' && method === 'GET') return send(200, await showcaseAsset(pool, config, 'info'));
      if (path === '/v1/auth/challenges' && method === 'POST') {
        const { challengeId, retryAfter } = await requestCode(pool, deliver, await readJson(req), req.socket.remoteAddress ?? 'local');
        res.setHeader('Retry-After', retryAfter);
        return send(202, { challengeId });
      }
      if (path === '/v1/auth/confirm' && method === 'POST') {
        const input = await readJson(req);
        const device = await confirmCode(pool, input);
        if (!device) throw new RequestProblem('unauthenticated', 401);
        res.setHeader('Set-Cookie', sessionCookie(device.token, 30 * 86400));
        return send(200, { accountId: device.accountId, deviceId: device.deviceId });
      }
      if(path==='/v1/support' && method==='POST')return send(201,await fileReport(pool,await readJson(req),config.storage));
      const decline=/^\/v1\/invitations\/([^/]+)\/decline$/.exec(path);
      if(decline && method==='POST'){
        if(/^[a-f0-9-]{36}$/i.test(decline[1]))await pool.query('UPDATE session_invitations SET cancelled=true WHERE id::text=$1 AND claimed_by IS NULL',[decline[1]]);
        return send(200,{received:true});
      }
      const actor = await currentDevice(pool, presentedToken(req, cookie));
      if(path==='/v1/trial' && config.profile==='reviewer'){
        if(method==='POST'){
          const trial=await beginTrial(pool,config,actor?.accountId);res.setHeader('Set-Cookie',sessionCookie(trial.token,1800));return send(200,{lesson:trial.lesson});
        }
        if(method==='GET')return send(200,{available:!!(await pool.query('SELECT 1 FROM reviewer_exercise')).rowCount,lesson:actor?(await activeTrial(pool,actor.accountId))?.lesson:null});
      }
      if (!actor) throw new RequestProblem('unauthenticated', 401);
      if(config.profile==='reviewer'){
        const trial=await activeTrial(pool,actor.accountId);
        const allowed=['','/approach','/reveal','/opposite','/approach.mp4','/reveal.mp4','/opposite.mp4','/answer','/pass','/reflection','/checkpoint','/drawings'];
        if(trial && path!=='/v1/me' && !allowed.some(suffix=>path==='/v1/lessons/'+trial.lesson+suffix))throw new RequestProblem('unavailable',404);
      }
      const owner = actor.accountId;
      if (req.headers['x-expected-account'] && req.headers['x-expected-account'] !== owner) {
        throw new RequestProblem('operation_conflict', 409);
      }
      if (path === '/v1/me' && method === 'GET') return send(200, actor);
      if(path==='/v1/reminders' && ['GET','POST'].includes(method))return send(200,await reminderSettings(pool,actor,method==='POST'?await readJson(req):null));
      if(path==='/v1/device-events' && method==='POST')return send(200,await noteDeviceEvent(pool,actor,await readJson(req)));
      if(path==='/v1/library' && method==='GET')return send(200,await library(pool,owner));
      if(path==='/v1/library' && method==='POST')return send(200,await updateLibrary(pool,owner,await readJson(req)));
      const preparationSource=/^\/v1\/sources\/([^/]+)\/(frames|suggestions)$/.exec(path);
      if(preparationSource?.[2]==='frames' && method==='GET')return send(200,await sampleFrames(pool,config.storage,owner,preparationSource[1]));
      if(preparationSource?.[2]==='suggestions' && method==='GET')return send(200,await momentSuggestions(pool,owner,preparationSource[1]));
      if(preparationSource?.[2]==='suggestions' && method==='POST')return send(200,await editMoment(pool,owner,preparationSource[1],await readJson(req)));
      if(path==='/v1/account/history' && method==='GET'){
        res.setHeader('Content-Disposition','attachment; filename="blindside-history.json"');return send(200,await accountHistory(pool,owner));
      }
      if(path==='/v1/account/close' && method==='POST')return send(200,await closeAccount(pool,config.storage,actor,await readJson(req)));
      if(path==='/v1/schedule' && method==='GET')return send(200,await scheduleHome(pool,actor));
      if(path==='/v1/schedule' && method==='POST')return send(200,await saveSchedule(pool,owner,await readJson(req)));
      if(path==='/v1/inbox' && method==='POST')return send(200,await inboxAction(pool,actor,await readJson(req)));
      if(path==='/v1/timer' && ['GET','POST'].includes(method))return send(200,await timer(pool,actor,method==='POST'?await readJson(req):null));
      const continuity=/^\/v1\/lessons\/([^/]+)\/(pack|checkpoint|sync-reflection)$/.exec(path);
      if(continuity?.[2]==='pack' && method==='GET')return send(200,await rehearsalPack(pool,owner,continuity[1]));
      if(continuity?.[2]==='checkpoint' && ['GET','POST'].includes(method))return send(200,await checkpoint(pool,owner,continuity[1],method==='POST'?await readJson(req):null));
      if(continuity?.[2]==='sync-reflection' && method==='POST')return send(200,await syncReflection(pool,owner,continuity[1],await readJson(req)));
      const attachment = /^\/v1\/attachment-parts\/([^/]+)\/(\d+)$/.exec(path);
      if (attachment && method === 'PUT') return send(200, await stageAttachment(pool, owner, req, attachment[1], Number(attachment[2])));
      if(path==='/v1/partners' && method==='GET') return send(200,availablePartners(owner));
      if(path==='/v1/partners/box/import' && method==='POST') return send(200,await boxPart(pool,config.storage,owner,await readJson(req)));
      if(path==='/v1/partners/box/export' && method==='POST') return send(200,await boxWrite(pool,owner,await readJson(req)));
      if(path==='/v1/partners/voice' && method==='POST') return send(200,await finishAttachment(pool,owner,req,path,await transcribe(pool,owner,{lessonId:req.headers['x-lesson'],
        operationId:req.headers['x-operation'],language:req.headers['x-language'],consent:req.headers['x-consent'],type:req.headers['content-type']},await attachmentBody(pool,owner,req,path,8*1024**2))));
      if(path==='/v1/preparation' && method==='GET') return send(200,await preparation(pool,owner));
      if(path==='/v1/preparation' && method==='POST') return send(200,await changePreparation(pool,owner,await readJson(req)));
      if(path==='/v1/practice' && method==='GET')return send(200,await practiceHome(pool,owner));
      if(path==='/v1/practice' && method==='POST')return send(200,await updatePractice(pool,owner,await readJson(req)));
      const scorecard=/^\/v1\/lessons\/([^/]+)\/assignment-summary$/.exec(path);
      if(scorecard && method==='GET')return send(200,await assignmentSummary(pool,owner,scorecard[1]));
      const assignment=/^\/v1\/lessons\/([^/]+)\/assignment$/.exec(path);
      if(assignment && method==='GET')return send(200,await assignmentStatus(pool,owner,assignment[1]));
      if(assignment && method==='POST')return send(200,await respondAssignment(pool,owner,assignment[1],await readJson(req)));
      const thread=/^\/v1\/lessons\/([^/]+)\/feedback\/([^/]+)$/.exec(path);
      if(thread && ['GET','POST'].includes(method))return send(200,await feedback(pool,owner,thread[1],thread[2],method==='POST'?await readJson(req):null));
      const ownedReviews=/^\/v1\/sessions\/([^/]+)\/team-reviews$/.exec(path);
      if(ownedReviews && method==='GET') return send(200,(await pool.query(`SELECT r.id,r.title,r.source_id AS "sourceId" FROM team_reviews r
        JOIN session_sources s ON s.id=r.source_id WHERE s.session_id=$1 AND r.owner_id=$2 AND NOT r.withdrawn AND r.expires_at>now()`,[ownedReviews[1],owner])).rows);
      const pass=/^\/v1\/lessons\/([^/]+)\/pass$/.exec(path);
      if(pass && method==='POST') return send(200,await revealSkipped(pool,owner,pass[1]));
      const exportRoute=/^\/v1\/lessons\/([^/]+)\/export$/.exec(path);
      if(exportRoute && method==='GET') {
        const asset=await exportLesson(pool,owner,exportRoute[1]);
        await noteDeviceEvent(pool,actor,{kind:'N12',entity:exportRoute[1],clear:false});
        res.setHeader('Content-Disposition','attachment; filename="blindside-lesson.zip"');
        return await serveClip(req,res,asset);
      }
      if(path==='/v1/lessons' && method==='GET') return send(200,await lessonsFor(pool,owner));
      if(path==='/v1/lessons' && method==='POST') return send(200,await publishLesson(pool,config.storage,owner,await readJson(req)));
      const lesson=/^\/v1\/lessons\/([^/]+)(?:\/(approach|reveal|opposite|answer|reflection|drawings)(\.mp4)?)?$/.exec(path);
      if(lesson?.[3] && !['approach','reveal','opposite'].includes(lesson[2]))throw new RequestProblem('unavailable',404);
      if(lesson && !lesson[2] && method==='GET'){
        const detail=await lessonDetail(pool,owner,lesson[1]);await pool.query('UPDATE assigned_history SET opened=true WHERE player_id=$1 AND lesson_id=$2',[owner,lesson[1]]);return send(200,detail);
      }
      if(lesson && ['approach','reveal','opposite'].includes(lesson[2]) && ['GET','HEAD'].includes(method)){
        const film=await lessonMovie(pool,owner,lesson[1],lesson[2]);
        if(method==='GET' && lesson[2]!=='approach')await pool.query('UPDATE assigned_history SET reviewed=true WHERE player_id=$1 AND lesson_id=$2',[owner,lesson[1]]);
        return await serveClip(req,res,film);
      }
      if(lesson?.[2]==='answer' && method==='POST') return send(200,await answerLesson(pool,owner,lesson[1],await readJson(req)));
      if(lesson?.[2]==='reflection' && method==='POST') return send(200,await reflect(pool,owner,lesson[1],await readJson(req)));
      const layerHistory=/^\/v1\/lessons\/([^/]+)\/drawings\/([^/]+)$/.exec(path);
      if(layerHistory && method==='GET') return send(200,await drawingHistory(pool,owner,layerHistory[1],layerHistory[2]));
      if(lesson?.[2]==='drawings' && ['GET','POST'].includes(method)) return send(200,await drawings(pool,owner,lesson[1],method==='POST'?await readJson(req):null));
      const alignment=/^\/v1\/sessions\/([^/]+)\/(alignments|audio-proposal)$/.exec(path);
      if(alignment?.[2]==='alignments' && method==='GET') return send(200,await mapsFor(pool,owner,alignment[1]));
      if(alignment?.[2]==='alignments' && method==='POST') return send(200,await saveAlignment(pool,owner,alignment[1],await readJson(req)));
      if(alignment?.[2]==='audio-proposal' && method==='POST') return send(200,await audioProposal(pool,config.storage,owner,alignment[1],await readJson(req)));
      if (path==='/v1/review-jobs' && method==='POST') return send(200,await enqueueReview(pool,owner,(await readJson(req)).sourceId));
      const reviewJob=/^\/v1\/review-jobs\/([^/]+)(?:\/(360\.mp4|720\.mp4|frames\.txt))?$/.exec(path);
      if(reviewJob && method==='GET'){
        let asset=await reviewAsset(pool,config.storage,owner,reviewJob[1],reviewJob[2]);
        // Vercel runs the daemon in production. A preview can render a permitted
        // review while the owner is polling it, using the same database lease.
        if (!reviewJob[2] && pool.hostedMedia && process.env.VERCEL_ENV === 'preview' && ['queued','running'].includes(asset.state)) {
          if (await processNextReview(pool,config.storage,reviewJob[1])) asset=await reviewAsset(pool,config.storage,owner,reviewJob[1]);
        }
        if(reviewJob[2]) return await serveClip(req,res,asset);
        return send(200,asset);
      }
      if (path==='/v1/uploads' && method==='POST') return send(200,await beginUpload(pool,owner,await readJson(req)));
      const transfer=/^\/v1\/uploads\/([^/]+)(?:\/(complete|parts\/(\d+)))?$/.exec(path);
      if(transfer && !transfer[2] && method==='GET') return send(200,await uploadStatus(pool,owner,transfer[1]));
      if(transfer?.[2]==='complete' && method==='POST') return send(200,await finishUpload(pool,config.storage,owner,transfer[1]));
      if(transfer?.[3] && method==='PUT') return send(200,await putPart(pool,config.storage,owner,transfer[1],Number(transfer[3]),
        req.headers['x-part-sha256'],await readBody(req,partSize,'quota_exceeded')));
      const timeline=/^\/v1\/sessions\/([^/]+)\/timeline$/.exec(path);
      if(timeline && method==='GET') return send(200,await matchTimeline(pool,owner,timeline[1]));
      if(timeline && method==='POST') return send(200,await changeTimeline(pool,owner,timeline[1],await readJson(req)));
      if (path==='/v1/team-reviews' && method==='GET') return send(200,await availableReviews(pool,owner));
      if (path==='/v1/team-reviews' && method==='POST') return send(200,await publishTeamReview(pool,config.storage,owner,await readJson(req)));
      const review=/^\/v1\/team-reviews\/([^/]+)(\/movie)?$/.exec(path);
      if (review?.[2] && method==='GET') return await serveClip(req,res,await reviewMovie(pool,owner,review[1]));
      if (review && !review[2] && method==='DELETE') {
        const receipt=await withdrawReview(pool,owner,review[1]);await rememberWithdrawal(pool,config.storage,'review',review[1]);return send(200,receipt);
      }
      if (path === '/v1/team-offers' && method === 'GET') return send(200, await offers(pool,actor.email));
      const offer = /^\/v1\/team-offers\/([^/]+)\/accept$/.exec(path);
      if (offer && method === 'POST') return send(200, await joinTeam(pool,actor,offer[1]));
      const team = /^\/v1\/workspaces\/([^/]+)\/roster$/.exec(path);
      if (team && method === 'GET') return send(200, await roster(pool,actor,team[1]));
      if (team && method === 'POST') return send(200, await manageTeam(pool,actor,team[1],await readJson(req)));
      if (path === '/v1/workspaces' && method === 'GET') return send(200, await workspaces(pool,owner));
      if (path === '/v1/workspaces' && method === 'POST') return send(200, await createTeamWorkspace(pool,owner,await readJson(req)));
      if (path === '/v1/invitations' && method === 'POST')
        return send(200, await issueInvitation(pool, owner, await readJson(req)));
      const invitation = /^\/v1\/invitations\/([^/]+)\/claim$/.exec(path);
      if (invitation && method === 'POST')
        return send(200, await claimInvitation(pool, actor, invitation[1]));
      const cancel = /^\/v1\/invitations\/([^/]+)\/cancel$/.exec(path);
      if (cancel && method==='POST') {
        const changed=await pool.query('UPDATE session_invitations SET cancelled=true WHERE id=$1 AND owner_id=$2 AND claimed_by IS NULL RETURNING id',[cancel[1],owner]);
        if (!changed.rowCount) throw new RequestProblem('unavailable',404);
        return send(200,changed.rows[0]);
      }
      if (path==='/v1/contributions' && method==='GET') return send(200,await cameraList(pool,owner));
      const incoming=/^\/v1\/sessions\/([^/]+)\/contributions$/.exec(path);
      if (incoming && method==='GET') return send(200,await cameraList(pool,owner,incoming[1]));
      const camera=/^\/v1\/contributions\/([^/]+)(\/movie)?$/.exec(path);
      if (camera && method==='POST' && !camera[2]){
        const input=await readJson(req),receipt=await cameraAction(pool,owner,camera[1],input);
        if(input.action==='withdraw')await rememberWithdrawal(pool,config.storage,'camera',camera[1]);return send(200,receipt);
      }
      if (camera?.[2] && method==='GET') return await serveClip(req,res,await cameraPreview(pool,owner,camera[1]));
      if (camera?.[2] && method==='PUT') return send(200,await finishAttachment(pool,owner,req,path,await cameraUpload(pool,config.storage,owner,camera[1],
        ()=>attachmentBody(pool,owner,req,path,32*1024*1024))));
      if (path === '/v1/devices' && method === 'GET') return send(200, await devices(pool, owner));
      if (path === '/v1/auth/signout' && method === 'POST') {
        await revokeDevice(pool, owner, actor.deviceId);
        res.setHeader('Set-Cookie', sessionCookie('', 0));
        return send(200, { signedOut: true });
      }
      if (path.startsWith('/v1/devices/') && method === 'DELETE') {
        await revokeDevice(pool, owner, path.slice('/v1/devices/'.length));
        return send(200, { revoked: true });
      }
      if (path === '/v1/notebook/next-task' && method === 'GET') return send(200, await nextNotebookTask(pool, owner));
      if (path === '/v1/sessions' && method === 'GET') return send(200, await listSessions(pool, owner));
      if (path === '/v1/sessions' && method === 'POST') {
        const result = await createSession(pool, owner, await readJson(req));
        return send(result.status, result.receipt);
      }
      const session = /^\/v1\/sessions\/([^/]+)(\/sources)?$/.exec(path);
      if (session && !session[2]) {
        if (method === 'GET') return send(200, await getSession(pool, owner, session[1]));
        if (method === 'PATCH')
          return send(200, await editSession(pool, owner, session[1], await readJson(req)));
      }
      if (session?.[2] && method === 'POST') {
        await getSession(pool, owner, session[1]);
        if (req.headers['x-footage-grant'] !== 'private-owner')
          throw new RequestProblem('invalid_request', 400);
        return send(
          200,
          await attachClip(
            pool,
            config.storage,
            owner,
            session[1],
            req.headers['idempotency-key'],
            req.headers['content-type'],
            await readBody(req, 32 * 1024 * 1024, 'quota_exceeded'),
          ),
        );
      }
      const source = /^\/v1\/sources\/([^/]+)(?:\/recording\.(mp4|webm))?$/.exec(path);
      if (source && ['GET','HEAD'].includes(method)){
        const clip=await privateClip(pool,config.storage,owner,source[1],false);
        if(source[2] && clip.type!=='video/'+source[2])throw new RequestProblem('unavailable',404);
        return await serveClip(req,res,clip);
      }
      throw new RequestProblem('unavailable', 404);
    } catch (error) {
      if (res.headersSent || res.destroyed) return;
      if (error instanceof RequestProblem && error.retryAfter) res.setHeader('Retry-After', error.retryAfter);
      if (error instanceof RequestProblem) send(error.status, { code: error.code });
      else send(503, { code: 'unavailable' });
    }
  };
}
