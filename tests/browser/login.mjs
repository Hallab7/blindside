import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

export async function login(page,email,storage) {
  await page.getByLabel('Email address').fill(email);
  async function request() {
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/v1/auth/challenges')),
      page.getByRole('button', { name: 'Get sign-in code' }).click(),
    ]);
    return response;
  }
  let issued = await request();
  if (issued.status() === 429) {
    await page.getByRole('button', { name: /^Try again in/ }).waitFor();
    await page.getByRole('button', { name: 'Get sign-in code' }).waitFor({
      timeout: (Number(issued.headers()['retry-after']) + 5) * 1000,
    });
    issued = await request();
  }
  if (issued.status() !== 202) throw new Error('Code request returned ' + issued.status());
  const { challengeId } = await issued.json();
  const message = JSON.parse(
    await readFile(join(storage, 'development-mail', challengeId + '.json'), 'utf8'),
  );
  await page.getByLabel('Sign-in code').fill(message.code);
  await page.getByRole('button', { name: 'Open my sessions' }).click();
}
