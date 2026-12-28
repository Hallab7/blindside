import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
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
  await page.getByLabel('Email address').fill(email);
  const issued = page.waitForResponse((r) => r.url().endsWith('/v1/auth/challenges'));
  await page.getByRole('button', { name: 'Get sign-in code' }).click();
  const { challengeId } = await (await issued).json();
  const message = JSON.parse(
    await readFile(join(config.storage, 'development-mail', challengeId + '.json'), 'utf8'),
  );
  await page.getByLabel('Sign-in code').fill(message.code);
  await page.getByRole('button', { name: 'Open my sessions' }).click();
  await page.waitForURL('**/app');
  await page.getByLabel('Session title').fill('Sunday fixture');
  await page.reload();
  assert.equal(await page.getByLabel('Session title').inputValue(), 'Sunday fixture');
  await page.getByRole('button', { name: 'Create session' }).click();
  await page.waitForURL('**/app/sessions/*');
  const privateUrl = page.url();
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
  await page.getByRole('link', { name: '← My sessions' }).click();
  await page.getByText('Signed-in devices').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/login');
  await page.goto(privateUrl);
  await page.waitForURL(url => url.pathname === '/login' && url.searchParams.get('next') === new URL(privateUrl).pathname);
  assert.equal(await page.getByRole('heading', { name: 'Thursday return' }).count(), 0);
  console.log(
    'Passed public entry, mobile layout, sign-in, draft restoration, original upload, private playback, rename and sign-out.',
  );
} finally {
  await browser.close();
}
