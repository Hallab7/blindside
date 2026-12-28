import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { environment } from '../../service/environment.mjs';
import { login } from './login.mjs';

const [email,id,title] = process.argv.slice(2);
const config = environment();
if (config.profile !== 'verification' || !/^android-[a-f0-9]+@example\.test$/.test(email) || !/^[a-f0-9-]{36}$/.test(id)) {
  throw new Error('Expected an Android verification fixture.');
}
const origin = 'http://127.0.0.1:' + config.port;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({baseURL:origin});
  const path = '/app/sessions/' + id;
  await page.goto(path);
  await login(page,email,config.storage);
  await page.waitForURL(origin + path);
  await page.getByRole('button',{name:'0.00s · Review this moment'}).waitFor();
  await page.locator('video').evaluate(video => {video.currentTime=2;});
  await page.getByRole('button',{name:'Mark this moment'}).click();
  await page.getByRole('button',{name:'2.00s · Review this moment'}).waitFor();
  await page.getByLabel('Session title').fill(title);
  await page.getByRole('button',{name:'Save title'}).click();
  await page.getByRole('heading',{name:title}).waitFor();
  assert.equal(new URL(page.url()).pathname,path);
} finally { await browser.close(); }
