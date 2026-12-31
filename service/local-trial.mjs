import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {environment, hostedReviewer} from './environment.mjs';
import {openEnvironment} from './bootstrap.mjs';
import {applicationApi} from './api.mjs';
import {readShowcase,showcaseAsset} from './project-showcase.mjs';
import {validId} from './workspace.mjs';

// Mount the isolated guest database on the same loopback server as the notebook.
// Only trial actions and the designated lesson can be reached through this mount.
export async function localTrial(config, notebookPool, origin, allowedOrigins) {
  const hosted = config.profile === 'hosted';
  if (hosted ? !process.env.BLINDSIDE_REVIEWER_DATABASE_URL : config.profile !== 'development') return null;
  const selection = await readShowcase(config);
  if (!validId(selection?.reviewerLesson)) return null;
  const guest = hosted ? hostedReviewer() : environment(parseEnv(await readFile('.local/reviewer/service.env','utf8')));
  if (guest.profile !== 'reviewer') throw new Error('Expected isolated reviewer credentials.');
  const pool = await openEnvironment(guest);
  const api = applicationApi({pool, config:guest, origin, allowedOrigins, deliver:async()=>{ throw new Error('Trial only'); }});
  const lesson = '/v1/lessons/'+selection.reviewerLesson;
  return {
    close:()=>pool.end(),
    async handle(req,res) {
      const unavailable=()=>{res.writeHead(404,{'Cache-Control':'no-store'});res.end();};
      const path=req.url.slice('/trial-api'.length).split('?')[0];
      if (!['/v1/trial','/v1/me',lesson].includes(path) && !path.startsWith(lesson+'/')) return unavailable();
      try {
        const active=await readShowcase(config);
        if(active?.job!==selection.job || active?.version!==selection.version || active?.reviewerLesson!==selection.reviewerLesson) return unavailable();
        await showcaseAsset(notebookPool,config,'info');
        const current=await pool.query('SELECT lesson_id FROM reviewer_exercise WHERE singleton');
        if(current.rows[0]?.lesson_id!==selection.reviewerLesson) return unavailable();
        req.url=req.url.slice('/trial-api'.length);
        await api(req,res);
      } catch {if(!res.headersSent)unavailable();else res.destroy();}
    },
  };
}
