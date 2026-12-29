import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {environment} from '../../service/environment.mjs';
const config=environment();
if(!['development','reviewer'].includes(config.profile))throw new Error('Use the local reviewer exercise.');
const base=config.profile==='development'?'/trial-api/v1':'/v1';
const baseURL='http://127.0.0.1:'+config.port;
const browser=await chromium.launch(),context=await browser.newContext({baseURL});
try {
  const page=await context.newPage();
  if(config.profile==='development'){
    await page.goto('/');
    const film=page.getByLabel('Featured match footage');
    assert.equal(await film.evaluate(v=>v.paused && v.currentTime===0),true);
    await page.getByRole('link',{name:'Try the decision',exact:true}).click();
  } else await page.goto('/trial');
  await page.getByRole('button',{name:'Start exercise'}).click();
  await page.getByRole('radio').first().waitFor();
  const {lesson}=await (await page.request.get(base+'/trial')).json();
  const root=base+'/lessons/'+lesson;
  assert.equal((await page.request.get(base+'/sessions')).status(),404);
  assert.equal((await page.request.get(root+'/reveal')).status(),404);
  await page.getByRole('radio').first().check();
  await page.getByRole('button',{name:'Commit first response'}).click();
  await page.getByLabel('Your reflection').waitFor();
  await page.waitForFunction(()=>document.querySelector('video')?.currentSrc.endsWith('/reveal.mp4') && document.querySelector('video').duration>0);
  assert.equal(await page.getByRole('button',{name:'Switch angle'}).count(),0);
  assert.equal((await page.request.get(root+'/opposite')).status(),404);
  const first=await (await page.request.get(base+'/me')).json();
  await page.getByRole('button',{name:'Reset exercise'}).click();
  await page.getByRole('button',{name:'Commit first response'}).waitFor();
  assert.notEqual((await (await page.request.get(base+'/me')).json()).accountId,first.accountId);
  assert.equal((await page.request.get(root+'/reveal')).status(),404);
  if(config.profile==='development')assert.equal((await page.request.get('/v1/me')).status(),401);
  const fresh=await browser.newContext({baseURL});
  assert.equal((await fresh.request.get(root)).status(),401);await fresh.close();
  console.log('Passed uploaded single-camera exercise, hidden reveal, reset and guest isolation.');
} finally { await browser.close(); }
