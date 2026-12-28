import { chromium } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { environment } from '../service/environment.mjs';

const config = environment();
if (config.profile !== 'reviewer') throw new Error('Use the isolated reviewer profile.');
const output = resolve('.local/release');
await mkdir(output, { recursive: true });
const scratch = await mkdtemp(join(tmpdir(), 'blindside-reviewer-'));
const browser = await chromium.launch();
try {
  const size = { width: 1280, height: 840 };
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:' + config.port,
    viewport: size,
    recordVideo: { dir: scratch, size },
  });
  const page = await context.newPage();
  const started = performance.now();
  const captions = [];
  const cue = (text) => captions.push({ at: Math.max(0, performance.now() - started), text });
  const until = async (seconds) => wait(Math.max(0, started + seconds * 1000 - performance.now()));
  const play = async () => {
    const video = page.locator('video').first();
    await video.scrollIntoViewIfNeeded();
    await video.evaluate(async (element) => {
      element.currentTime = 0;
      await element.play();
    });
  };
  await page.goto('/trial');
  await page.getByRole('button', { name: 'Start reviewer exercise' }).waitFor();
  cue(
    'Two illustrated cameras recorded one passing exercise. Each reviewer starts with a private first response.',
  );
  await until(7);
  await page.getByRole('button', { name: 'Start reviewer exercise' }).click();
  await page.getByRole('radio', { name: 'Use the supporting player' }).waitFor();
  cue('Watch the ball approach. The outcome and second angle are still hidden.');
  await play();
  await until(19);
  await page.getByRole('radio', { name: 'Use the supporting player' }).check();
  await page
    .getByLabel('What did you see?')
    .pressSequentially('Space behind the receiver gives the supporting player a return pass.', {
      delay: 55,
    });
  cue(
    'This is one interpretation. The player records the choice, confidence and reason before seeing the outcome.',
  );
  await until(35);
  await page.getByRole('button', { name: 'Commit first response' }).click();
  await page.getByText('The receiver returned the ball diagonally to the supporting player.').waitFor();
  cue('The first response is saved. Play the next seconds to see what happened.');
  await play();
  await until(47);
  await page.getByRole('button', { name: 'Switch angle' }).click();
  await page.waitForFunction(() =>
    document.querySelector('video')?.currentSrc.endsWith('/opposite.mp4'),
  );
  cue('The opposite view shows the same play from the other side of the pitch.');
  await play();
  await until(61);
  await page
    .getByLabel('Your reflection')
    .pressSequentially('Next time I will check for the supporting run before the ball arrives.', {
      delay: 40,
    });
  await page.getByRole('button', { name: 'Save reflection' }).click();
  await page.getByText('Reflection saved.').waitFor();
  cue('A reflection records the next practice cue. The original decision stays intact.');
  await until(78);
  await page.getByRole('button', { name: 'Reset reviewer exercise' }).click();
  await page.getByRole('button', { name: 'Commit first response' }).waitFor();
  await page.locator('video').first().scrollIntoViewIfNeeded();
  cue('Reset starts a fresh reviewer. The first choice and outcome are hidden again.');
  await until(90);
  const recording = page.video();
  await context.close();
  const stamp = (ms) => new Date(Math.max(0, Math.round(ms))).toISOString().slice(11, 23);
  const vtt =
    'WEBVTT\n\n' +
    captions
      .map((c, i) => stamp(c.at) + ' --> ' + stamp(captions[i + 1]?.at ?? 90000) + '\n' + c.text + '\n')
      .join('\n');
  const subtitles = join(output, 'reviewer-walkthrough.vtt');
  await writeFile(subtitles, vtt);
  const movie = join(output, 'reviewer-walkthrough.mp4');
  execFileSync(
    process.env.BLINDSIDE_FFMPEG || 'ffmpeg',
    [
      '-y',
      '-nostdin',
      '-loglevel',
      'error',
      '-i',
      await recording.path(),
      '-i',
      subtitles,
      '-map',
      '0:v',
      '-map',
      '1:s',
      '-an',
      '-vf',
      'tpad=stop_mode=clone:stop_duration=3',
      '-t',
      '90',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '22',
      '-pix_fmt',
      'yuv420p',
      '-c:s',
      'mov_text',
      '-metadata:s:s:0',
      'language=eng',
      '-disposition:s:0',
      'default',
      '-movflags',
      '+faststart',
      movie,
    ],
    { windowsHide: true },
  );
  console.log('Recorded reviewer walkthrough with English captions at ' + movie);
} finally {
  await browser.close();
  await rm(scratch, { recursive: true, force: true });
}
