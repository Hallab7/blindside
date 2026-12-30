import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from '@playwright/test';
import { environment } from '../../service/environment.mjs';
import { login } from './login.mjs';

const config = environment();
assert.equal(config.profile, 'verification');
const browser = await chromium.launch();
const context = await browser.newContext({
  baseURL: 'http://127.0.0.1:' + config.port,
  viewport: { width: 390, height: 844 },
});
const page = await context.newPage();
page.setDefaultTimeout(25000);
const ownerEmail = 'guided-' + randomUUID() + '@example.test';
const question = 'Which movement would you choose?';
async function next(label) {
  await page.goto('/notebook');
  const card = page.locator('.continue-task');
  const link = card.getByRole('link', { name: label });
  const destination = await link.getAttribute('href');
  await link.click();
  await page.waitForURL(new URL(destination, page.url()).href);
}
try {
  await page.goto('/notebook');
  await login(page, ownerEmail, config.storage);
  await page.waitForURL('**/notebook');
  assert.equal(await page.locator('.continue-task').count(), 0);
  await page.getByLabel('Session title').fill('First training session');
  await page.getByRole('button', { name: 'Create session' }).click();
  await page.getByLabel('Video file').waitFor();
  await next('Add footage');
  await page
    .getByLabel('Video file')
    .setInputFiles(process.env.BLINDSIDE_TEST_CLIP || 'tests/fixtures/training-pass.mp4');
  await page.locator('.upload-panel').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Add private clip' }).click();
  await page.getByLabel('Private session recording').waitFor();
  await next('Mark a decision point');
  const forward = page.getByRole('button', { name: 'Next frame' });
  await forward.click({ timeout: 60000 });
  await page.getByLabel('Private session recording').focus();
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => parseFloat(document.querySelector('output').textContent) === 0);
  await page.keyboard.press('ArrowRight');
  const timestamp = page.getByLabel('Selected timestamp');
  await page.waitForFunction(() => parseFloat(document.querySelector('output').textContent) > 0);
  const first = await timestamp.textContent();
  await page.getByRole('button', { name: 'Previous frame' }).click();
  await page.waitForFunction(() => parseFloat(document.querySelector('output').textContent) === 0);
  await forward.click();
  assert.equal(await timestamp.textContent(), first);
  await page.getByLabel('Private session recording').evaluate((v) => {
    v.currentTime = 2;
  });
  await page.waitForFunction(() => parseFloat(document.querySelector('output').textContent) > 1.8);
  const cut = parseFloat(await timestamp.textContent());
  await page.getByRole('button', { name: 'Mark this moment' }).click();
  await page.getByRole('link', { name: 'Write the question' }).waitFor();
  await next('Write the question');
  assert.equal(Number(await page.locator('input[name=cut]').inputValue()), cut);
  await page.getByLabel('Decision question').fill(question);
  await page.getByLabel('Neutral choices').fill('Turn inside\nPlay wide');
  await page.getByLabel('What happened next?').fill('The pass went wide.');
  const authorUrl = page.url();
  await page.reload();
  await page.getByText('Draft restored in this tab.').waitFor();
  assert.equal(await page.getByLabel('Decision question').inputValue(), question);
  assert.equal(await page.getByLabel('Neutral choices').inputValue(), 'Turn inside\nPlay wide');
  await page.goto('/notebook');
  await page.goBack();
  await page.getByText('Draft restored in this tab.').waitFor();
  await page.request.post('/v1/auth/signout');
  await page.goto('/login');
  await login(page, 'second-' + randomUUID() + '@example.test', config.storage);
  await page.waitForURL('**/notebook');
  await page.goto(authorUrl);
  assert.equal(await page.getByLabel('Decision question').count(), 0);
  await page.request.post('/v1/auth/signout');
  await page.goto('/login');
  await login(page, ownerEmail, config.storage);
  await page.waitForURL('**/notebook');
  await page.goto(authorUrl);
  await page.getByText('Draft restored in this tab.').waitFor();
  await page.getByLabel('Neutral choices').fill('Turn inside\nturn inside');
  await page.getByLabel('I checked the approach').check();
  await page.getByRole('button', { name: 'Publish and rehearse' }).click();
  await page.getByText('Give each choice a different action.', { exact: false }).waitFor();
  await page.getByLabel('Neutral choices').fill('Turn inside\nPlay wide');
  const end = page.getByLabel('Reveal ends (seconds)');
  const originalEnd = await end.inputValue();
  await end.fill(String(cut));
  await page.getByRole('button', { name: 'Publish and rehearse' }).click();
  assert.equal(await end.getAttribute('aria-invalid'), 'true');
  await end.fill(originalEnd);
  await page.route('**/v1/lessons', (route) => route.fulfill({ status: 503, body: '{}' }), { times: 1 });
  await page.getByRole('button', { name: 'Publish and rehearse' }).click();
  await page.getByText('Publication did not finish.', { exact: false }).waitFor();
  assert.equal(await page.getByLabel('Decision question').inputValue(), question);
  await page.getByRole('button', { name: 'Publish and rehearse' }).click();
  await page.waitForURL('**/notebook/studio/*');
  await next('Open the decision');
  assert.equal(await page.getByText('The pass went wide.').count(), 0);
  const lessonId = new URL(page.url()).pathname.split('/').at(-1);
  await page.getByRole('radio', { name: 'Play wide' }).check();
  await page.getByRole('button', { name: 'Commit first response' }).click();
  await page.getByText('The pass went wide.').waitFor();
  await next('Add your reflection');
  await page.getByLabel('Your reflection').fill('Check for the wide runner.');
  await page.reload();
  await page.getByText('Draft restored in this tab.').waitFor();
  assert.equal(await page.getByLabel('Your reflection').inputValue(), 'Check for the wide runner.');
  await page.getByRole('button', { name: 'Save reflection' }).click();
  await page.getByRole('link', { name: 'Take a cue to training' }).waitFor();
  assert.equal(
    await page.evaluate(() =>
      Object.keys(sessionStorage).some(
        (k) =>
          k.startsWith('blindside.reflection.') ||
          (k.startsWith('blindside.author.') && !k.endsWith('.selection')),
      ),
    ),
    false,
  );
  await next('Save a training cue');
  assert.equal(await page.getByLabel('Related decision').inputValue(), lessonId);
  await page.getByLabel('What will you try?').fill('Scan before the pass');
  await page.getByLabel('Practice date').fill('2027-01-10T10:00');
  await page.getByRole('button', { name: 'Save practice cue' }).click();
  await page.getByRole('heading', { name: 'Scan before the pass' }).waitFor();
  await page.goto('/notebook');
  await page.getByRole('heading', { name: 'Your sessions' }).waitFor();
  assert.equal(await page.locator('.continue-task').count(), 0);
  for (const title of ['Tuesday drills', 'Friday match']) {
    await page.getByLabel('Session title').fill(title);
    await page.getByRole('button', { name: 'Create session' }).click();
    await page.getByRole('heading', { name: title }).waitFor();
    await page.goto('/notebook');
    await page.locator('.continue-task').getByRole('heading', { name: title }).waitFor();
  }
  await page.getByRole('link', { name: 'Tuesday drills' }).click();
  await page.getByRole('heading', { name: 'Tuesday drills', exact: true }).waitFor();
  await page.getByLabel('Session title').fill('Tuesday follow-up');
  await page.getByRole('button', { name: 'Save title' }).click();
  await page.getByRole('heading', { name: 'Tuesday follow-up' }).waitFor();
  await page.goto('/notebook');
  await page.locator('.continue-task').getByRole('heading', { name: 'Tuesday follow-up' }).waitFor();
  console.log(
    'Passed phone-width frame stepping, guided publication, persisted resume stages and linked field cue.',
  );
} finally {
  await browser.close();
}
