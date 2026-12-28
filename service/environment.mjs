import { isAbsolute, resolve } from 'node:path';

export const profiles = ['development', 'verification', 'pilot', 'reviewer'];

export function environment(source = process.env) {
  const profile = source.BLINDSIDE_ENV;
  if (!profiles.includes(profile)) throw new Error('Set BLINDSIDE_ENV to a supported environment.');
  const databaseName = 'blindside_' + profile;
  const databaseUrl = source.BLINDSIDE_DATABASE_URL;
  if (!databaseUrl) throw new Error('BLINDSIDE_DATABASE_URL is required.');
  let target;
  try {
    target = new URL(databaseUrl);
  } catch {
    throw new Error('Invalid database connection setting.');
  }
  if (
    !['postgres:', 'postgresql:'].includes(target.protocol) ||
    target.pathname !== '/' + databaseName ||
    decodeURIComponent(target.username) !== databaseName
  )
    throw new Error('Database principal or database name does not match the environment.');
  if (!source.BLINDSIDE_PRIVATE_ROOT || !isAbsolute(source.BLINDSIDE_PRIVATE_ROOT)) {
    throw new Error('Set BLINDSIDE_PRIVATE_ROOT to an absolute private storage directory.');
  }
  const port = Number(source.BLINDSIDE_PORT ?? 4310);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid service port.');
  return {
    profile,
    databaseName,
    databaseUrl,
    port,
    storage: resolve(source.BLINDSIDE_PRIVATE_ROOT, profile),
  };
}
