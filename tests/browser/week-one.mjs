import { login } from './login.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from '@playwright/test';
import { environment } from '../../service/environment.mjs';

const config = environment();
if (config.profile !== 'verification')
  throw new Error('Run browser checks against the dedicated verification profile.');
const origin = 'http://127.0.0.1:' + config.port;
const browser = await chromium.launch();
const context = await browser.newContext({ baseURL: origin, viewport: { width: 1366, height: 900 } });
const page = await context.newPage();
const output = resolve('.local/browser-evidence');
await mkdir(output, { recursive: true });
try {
  await page.goto('/');
  await page.getByRole('heading', { name: 'What would you play?' }).waitFor();
  await page.screenshot({ path: join(output, 'home-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: join(output, 'home-mobile.png'), fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('link', { name: 'Start a session' }).click();
  await page.waitForURL('**/login');
  const email = 'web-' + randomUUID() + '@example.test';
  await login(page,email,config.storage);
  await page.waitForURL('**/app');
  await page.getByLabel('Session title').fill('Sunday fixture');
  await page.reload();
  assert.equal(await page.getByLabel('Session title').inputValue(), 'Sunday fixture');
  await page.getByRole('button', { name: 'Create session' }).click();
  await page.waitForURL('**/app/sessions/*');
  const privateUrl = page.url();
  await page.reload();
  await page.getByRole('heading', { name: 'Sunday fixture' }).waitFor();
  await page.getByLabel('Video file').setInputFiles('clients/web/public/training-pass.mp4');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Add private clip' }).click();
  await page.locator('video').waitFor();
  await page.waitForFunction(() => document.querySelector('video')?.duration === 6);
  await page.locator('video').evaluate(video => { video.currentTime = 2; });
  await page.getByRole('button', { name: 'Mark this moment' }).click();
  await page.getByRole('button', { name: '2.00s · Review this moment' }).waitFor();
  await page.getByLabel('Session title').fill('Thursday return');
  await page.getByRole('button', { name: 'Save title' }).click();
  await page.getByRole('heading', { name: 'Thursday return' }).waitFor();
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.screenshot({ path: join(output, 'session-desktop.png'), fullPage: true });
  const guestEmail = 'guest-' + randomUUID() + '@example.test';
  await page.getByText('Invite a contributor').click();
  await page.getByLabel('Contributor email').fill(guestEmail);
  await page.getByRole('button', {name:'Create invitation link'}).click();
  const link = await page.getByLabel('Private invitation link').inputValue();
  const guest = await browser.newContext({baseURL:origin});
  const invited = await guest.newPage();
  await invited.goto(link);
  await invited.getByRole('button',{name:'Accept invitation'}).click();
  await invited.waitForURL(url=>url.pathname==='/login');
  await login(invited,guestEmail,config.storage);
  await invited.waitForURL('**/join');
  await invited.getByRole('button',{name:'Accept invitation'}).click();
  await invited.getByText('You are registered as a contributor for this session.').waitFor();
  const protectedResponse = await invited.request.get(privateUrl.replace('/app/sessions/','/v1/sessions/'));
  assert.equal(protectedResponse.status(),404);
  await guest.close();
  await page.getByRole('link', { name: '← My sessions' }).click();
  await page.waitForURL('**/app');
  await page.getByRole('heading', { name: 'New session' }).waitFor();
  async function signOut() {
    await page.getByText('Signed-in devices').click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL('**/login');
  }
  await page.getByLabel('Session title').fill('Unsent private note');
  await signOut();
  await page.goto(privateUrl);
  await page.waitForURL(url => url.pathname === '/login' && url.searchParams.get('next') === new URL(privateUrl).pathname);
  assert.equal(await page.getByRole('heading', { name: 'Thursday return' }).count(), 0);
  await page.goto('/login');
  await login(page, guestEmail, config.storage);
  await page.waitForURL('**/app');
  const title = page.getByLabel('Session title');
  assert.equal(await title.inputValue(), '');
  await title.fill('Contributor draft');
  await signOut();
  await login(page, email, config.storage);
  await page.waitForURL('**/app');
  await page.waitForFunction(() => document.querySelector('input[placeholder="Sunday five-a-side"]')?.value === 'Unsent private note');
  console.log(
    'Passed public entry, mobile layout, private playback, invitations, account switching and draft recovery.',
  );
} finally {
  await browser.close();
}
