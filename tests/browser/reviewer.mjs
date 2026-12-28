import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {environment} from '../../service/environment.mjs';
const config=environment();if(config.profile!=='reviewer')throw new Error('Run against the reviewer service.');
const browser=await chromium.launch(),context=await browser.newContext({baseURL:'http://127.0.0.1:'+config.port});
try{
  const page=await context.newPage();await page.goto('/trial');await page.getByRole('button',{name:'Start reviewer exercise'}).click();
  const title=page.getByRole('heading',{name:'Where would you play as the ball arrives?'});await title.waitFor();
  const {lesson}=await (await page.request.get('/v1/trial')).json();
  const root='/v1/lessons/'+lesson;
  assert.equal((await page.request.get('/v1/sessions')).status(),404);
  assert.equal((await page.request.get(root+'/opposite')).status(),404);
  await page.getByRole('radio',{name:'Use the supporting player'}).check();
  await page.getByRole('button',{name:'Commit first response'}).click();
  await page.getByText('The receiver returned the ball diagonally to the supporting player.').waitFor();
  await page.getByRole('button',{name:'Switch angle'}).click();
  await page.waitForFunction(()=>document.querySelector('video')?.currentSrc.endsWith('/opposite.mp4') && document.querySelector('video').duration>3);
  const near=await (await page.request.get(root+'/reveal')).body(),far=await (await page.request.get(root+'/opposite')).body();
  assert.ok(!near.equals(far));
  const first=await (await page.request.get('/v1/me')).json();
  await page.getByRole('button',{name:'Reset reviewer exercise'}).click();
  await page.getByRole('button',{name:'Commit first response'}).waitFor();
  assert.notEqual((await (await page.request.get('/v1/me')).json()).accountId,first.accountId);
  assert.equal((await page.request.get(root+'/reveal')).status(),404);
  const fresh=await browser.newContext({baseURL:'http://127.0.0.1:'+config.port});
  assert.equal((await fresh.request.get(root)).status(),401);await fresh.close();
  console.log('Passed isolated reviewer entry, hidden reveal, two authorized perspectives, reset and fresh identity.');
}finally{await browser.close();}
