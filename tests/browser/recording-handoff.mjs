import assert from 'node:assert/strict';
import { copyFile, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { chromium } from '@playwright/test';
import { login } from './login.mjs';
import { environment } from '../../service/environment.mjs';

const config = environment();
assert.equal(config.profile, 'verification');
const dir = await mkdtemp(join(tmpdir(), 'blindside-import-'));
const movie = join(dir, 'Full training clip.mp4');
const browser = await chromium.launch();
try {
  // A legal MP4 free-space box crosses the size threshold without adding footage.
  await copyFile('tests/fixtures/training-pass.mp4', movie);
  const handle = await open(movie, 'r+');
  try {
    const length = (await handle.stat()).size;
    const padding = 33 * 1024 * 1024,
      box = Buffer.alloc(8);
    box.writeUInt32BE(padding);
    box.write('free', 4);
    await handle.write(box, 0, 8, length);
    await handle.truncate(length + padding);
  } finally {
    await handle.close();
  }
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:' + config.port,
    viewport: { width: 390, height: 844 },
  });
  const p = await context.newPage();
  await p.goto('/notebook');
  await login(p, 'import-' + randomUUID() + '@example.test', config.storage);
  await p.waitForURL('**/notebook');
  await p.getByLabel('Session title').fill('Full recording handoff');
  await p.getByRole('button', { name: 'Create session' }).click();
  const panel = p.locator('.upload-panel');
  async function pick() {
    await panel.getByLabel('Video file').setInputFiles(movie);
    await panel.getByText('33.0 MiB').waitFor();
    await panel.getByRole('checkbox').check();
  }
  await pick();
  let partZero = 0;
  p.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().endsWith('/parts/0')) partZero++;
  });
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let hit;
  const secondPart = new Promise((resolve) => {
    hit = resolve;
  });
  await p.route(
    '**/parts/1',
    async (route) => {
      hit();
      await gate;
      await route.abort().catch(() => {});
    },
    { times: 1 },
  );
  await panel.getByRole('button', { name: 'Import full recording' }).click();
  let timeout;
  try {
    await Promise.race([
      secondPart,
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Second upload part never started')), 30000);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
  await panel.getByRole('button', { name: 'Pause upload' }).click();
  release();
  await panel.getByText('Upload paused.', { exact: false }).waitFor();
  await p.reload();
  await pick();
  await panel.getByRole('button', { name: 'Import full recording' }).click();
  await p.getByLabel('Private session recording').waitFor({ timeout: 60000 });
  assert.equal(partZero, 1, 'Previously uploaded part should be reused.');
  await p.getByRole('button', { name: 'Prepare source frames' }).click();
  await p.getByText('Source frames ready.', { exact: false }).waitFor({ timeout: 60000 });
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  console.log('Large recording selected once, paused, resumed after refresh and prepared for frame review.');
} finally {
  await browser.close();
  await rm(dir, { recursive: true, force: true });
}
