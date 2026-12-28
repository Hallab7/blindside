import {mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {chromium} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {environment} from '../../service/environment.mjs';
import {login} from './login.mjs';
import assert from 'node:assert/strict';
const config=environment();
if(config.profile!=='verification')throw new Error('Use the isolated verification profile.');
const browser=await chromium.launch(),context=await browser.newContext({baseURL:'http://127.0.0.1:'+config.port});
const page=await context.newPage(),metrics=[],findings=[];
try{
  for(const width of [390,1280]){
    await page.setViewportSize({width,height:900});
    for(const path of ['/','/how-it-works','/download','/support','/login']){
      const start=performance.now();
      await page.goto(path);await page.locator('main h1').waitFor();metrics.push({width,path,milliseconds:Math.round(performance.now()-start)});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' overflows');
    }
  }
  await page.goto('/app/library');
  await page.waitForURL(url => url.pathname==='/login' && url.searchParams.get('next')==='/app/library');
  await login(page,'quality'+randomUUID().replaceAll('-','')+'@example.test',config.storage);
  await page.waitForURL('**/app/library');
  for(const path of ['/','/support','/app','/app/preparation','/app/practice','/app/schedule','/app/account','/app/library','/app/teams','/app/studio','/app/contributions']){
    await page.setViewportSize({width:390,height:844});
    await page.goto(path);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' overflows on mobile');
    await page.setViewportSize({width:1280,height:900});
    await page.goto(path);await page.locator('main h1').waitFor();
    const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    for(const v of result.violations)findings.push({path,rule:v.id,impact:v.impact,selectors:v.nodes.slice(0,3).map(n=>n.target)});
  }
  await mkdir('.local/release',{recursive:true});
  await writeFile('.local/release/browser-quality.json',JSON.stringify({at:new Date(),metrics,findings},null,2));
  const times=metrics.map(m=>m.milliseconds).sort((a,b)=>a-b);
  console.log('Chromium page-to-heading times across '+times.length+' local navigations: median '+times[Math.floor(times.length/2)]+' ms; slowest '+times.at(-1)+' ms.');
  assert.deepEqual(findings,[]);
}finally{await browser.close();}
