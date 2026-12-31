import { mkdir, writeFile, readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import nodemailer from 'nodemailer';

export function codeDelivery(config, env = process.env) {
  if (env.BLINDSIDE_SMTP_HOST && env.BLINDSIDE_MAIL_FROM) {
    const port = Number(env.BLINDSIDE_SMTP_PORT || 465);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid SMTP port.');
    if (Boolean(env.BLINDSIDE_SMTP_USER) !== Boolean(env.BLINDSIDE_SMTP_PASSWORD)) throw new Error('Set both SMTP credentials.');
    const transport = nodemailer.createTransport({
      host: env.BLINDSIDE_SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: env.BLINDSIDE_SMTP_USER
        ? { user: env.BLINDSIDE_SMTP_USER, pass: env.BLINDSIDE_SMTP_PASSWORD }
        : undefined,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    return ({ email, code }) =>
      transport.sendMail({
        from: env.BLINDSIDE_MAIL_FROM,
        to: { name: '', address: email },
        subject: 'Your Blindside sign-in code',
        text: 'Enter this code in Blindside within ten minutes: ' + code,
      });
  }
  if (!['development', 'verification'].includes(config.profile))
    throw new Error('Configure a mail transport for this environment.');
  const dir = join(config.storage, 'development-mail');
  return async (message) => {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    for (const name of await readdir(dir)) {
      if (!/^[a-f0-9-]+\.json$/.test(name)) continue;
      const path = join(dir, name);
      const item = await stat(path).catch(() => null);
      if (item && Date.now() - item.mtimeMs > 600000)
        await unlink(path).catch((error) => {
          if (error.code !== 'ENOENT') throw error;
        });
    }
    await writeFile(join(dir, message.id + '.json'), JSON.stringify(message), { flag: 'wx', mode: 0o600 });
  };
}
