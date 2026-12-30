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
  for (const [legacy, canonical] of [
    ['/download', '/notebook'],
    ['/app', '/notebook'],
    ['/app/library?filter=recent', '/notebook/library?filter=recent'],
  ]) {
    const response = await context.request.get(legacy, { maxRedirects: 0 });
    assert.equal(response.status(), 308);
    assert.equal(new URL(response.headers().location, response.url()).href, new URL(canonical, response.url()).href);
  }
  for(const width of [390,1280]){
    await page.setViewportSize({width,height:900});
    for(const path of ['/','/how-it-works','/coaches','/support','/login']){
      const start=performance.now();
      await page.goto(path);await page.locator('main h1').waitFor();metrics.push({width,path,milliseconds:Math.round(performance.now()-start)});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' overflows');
    }
  }
  await page.goto('/');
  const playerTab = page.getByRole('tab',{name:'Player',exact:true});
  await playerTab.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByRole('tab',{name:'Coach',exact:true}).getAttribute('aria-selected'),'true');
  await page.getByRole('tabpanel').getByRole('link',{name:'Read the coach guide'}).waitFor();
  await page.setViewportSize({width:320,height:720});
  const roleTabs = page.getByRole('tablist', {name:'Your role'});
  const sectionHeading = page.getByRole('heading', {name:'Find your role.'});
  assert.equal((await roleTabs.boundingBox()).width, (await sectionHeading.boundingBox()).width);
  for (const name of ['Camera contributor', 'Player', 'Coach']) {
    await page.keyboard.press('ArrowRight');
    const selected = roleTabs.getByRole('tab', {name, selected:true});
    assert.ok(await selected.getByText(name, {exact:true}).isVisible());
    const spareWidth = await selected.evaluate(tab => {
      const style = getComputedStyle(tab);
      const content = tab.querySelector('svg').getBoundingClientRect().width
        + tab.querySelector('span').getBoundingClientRect().width + parseFloat(style.columnGap);
      return tab.clientWidth - content - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    });
    assert.ok(Math.abs(spareWidth) <= 1, name + ' should fit its icon and label');
    assert.equal(await roleTabs.locator('button span:visible').count(), 1);
    const boxes = await roleTabs.getByRole('tab').evaluateAll(tabs =>
      tabs.map(tab => {
        const {top,left,right,width} = tab.getBoundingClientRect();
        return {top,left,right,width,selected:tab.getAttribute('aria-selected') === 'true'};
      })
    );
    assert.ok(boxes.every(box => box.top === boxes[0].top && box.width >= 44));
    const inactive = boxes.filter(box => !box.selected);
    assert.ok(Math.abs(inactive[0].width - inactive[1].width) <= 1);
    const group = await roleTabs.boundingBox();
    assert.ok(Math.abs(boxes[0].left - group.x - 4) <= 1);
    assert.ok(Math.abs(group.x + group.width - boxes.at(-1).right - 4) <= 1);
    assert.ok(boxes[0].left >= 0 && boxes.at(-1).right <= 320);
  }
  await page.setViewportSize({width:520,height:720});
  assert.equal(await roleTabs.locator('button span:visible').count(), 3);
  await page.setViewportSize({width:320,height:720});
  await page.getByRole('button',{name:'Open main menu'}).click();
  await page.getByRole('dialog').getByRole('link',{name:'How it works'}).click();
  await page.waitForURL('**/how-it-works');
  assert.equal(await page.getByRole('dialog').count(),0);
  await page.goto('/notebook/library');
  await page.waitForURL(url => url.pathname==='/login' && url.searchParams.get('next')==='/notebook/library');
  await login(page,'quality'+randomUUID().replaceAll('-','')+'@example.test',config.storage);
  await page.waitForURL('**/notebook/library');
  const advanced=page.getByText('Filter recordings',{exact:true});
  assert.equal(await page.getByLabel('Saved search name').isVisible(),false);
  await advanced.click();
  await page.getByLabel('Saved search name').waitFor();
  await advanced.click();
  const toggle=page.getByRole('button',{name:'Open notebook navigation'});
  await toggle.click();
  const drawer=page.getByRole('dialog');
  assert.equal(await drawer.getByRole('link',{name:'Film library'}).getAttribute('aria-current'),'page');
  await page.keyboard.press('Escape');
  assert.ok(await toggle.evaluate(button=>document.activeElement===button));
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('navigation',{name:'Notebook',exact:true}).getByRole('link',{name:'Field practice'}).click();
  await page.waitForURL('**/notebook/practice');
  assert.equal(await page.getByRole('navigation',{name:'Notebook',exact:true}).getByRole('link',{name:'Field practice'}).getAttribute('aria-current'),'page');
  for(const path of ['/','/support','/notebook','/notebook/preparation','/notebook/practice','/notebook/schedule','/notebook/account','/notebook/library','/notebook/teams','/notebook/studio','/notebook/contributions']){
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
