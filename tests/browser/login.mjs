import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

export async function login(page,email,storage) {
  await page.getByLabel('Email address').fill(email);
  const issued = page.waitForResponse((r) => r.url().endsWith('/v1/auth/challenges'));
  await page.getByRole('button', { name: 'Get sign-in code' }).click();
  const { challengeId } = await (await issued).json();
  const message = JSON.parse(
    await readFile(join(storage, 'development-mail', challengeId + '.json'), 'utf8'),
  );
  await page.getByLabel('Sign-in code').fill(message.code);
  await page.getByRole('button', { name: 'Open my sessions' }).click();
}
