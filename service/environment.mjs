import { tmpdir } from 'node:os';
import { isAbsolute, resolve } from 'node:path';

export const profiles = ['development', 'verification', 'pilot', 'reviewer', 'hosted'];

export function environment(source = process.env) {
  const profile = source.BLINDSIDE_ENV;
  if (!profiles.includes(profile)) throw new Error('Set BLINDSIDE_ENV to a supported environment.');
  const hosted = profile === 'hosted';
  const databaseUrl = hosted ? source.DATABASE_URL : source.BLINDSIDE_DATABASE_URL;
  if (!databaseUrl) throw new Error((hosted ? 'DATABASE_URL' : 'BLINDSIDE_DATABASE_URL') + ' is required.');
  let target;
  try {
    target = new URL(databaseUrl);
  } catch {
    throw new Error('Invalid database connection setting.');
  }
  const databaseName = hosted ? decodeURIComponent(target.pathname.slice(1)) : 'blindside_' + profile;
  const databaseRole = hosted ? decodeURIComponent(target.username) : databaseName;
  if (
    !databaseName || !databaseRole || !['postgres:', 'postgresql:'].includes(target.protocol) ||
    decodeURIComponent(target.pathname.slice(1)) !== databaseName ||
    decodeURIComponent(target.username) !== databaseRole
  )
    throw new Error('Database principal or database name does not match the environment.');
  if (!hosted && (!source.BLINDSIDE_PRIVATE_ROOT || !isAbsolute(source.BLINDSIDE_PRIVATE_ROOT))) {
    throw new Error('Set BLINDSIDE_PRIVATE_ROOT to an absolute private storage directory.');
  }
  const port = Number(hosted ? source.PORT ?? 80 : source.BLINDSIDE_PORT ?? 4310);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid service port.');
  return {
    profile,
    databaseName,
    databaseRole,
    deploymentScope: hosted ? [source.VERCEL_PROJECT_ID || 'blindside', source.VERCEL_TARGET_ENV || source.VERCEL_ENV || 'production'].join('/') : null,
    databaseUrl,
    databaseCA: hosted ? source.BLINDSIDE_DATABASE_CA : undefined,
    port,
    storage: hosted ? resolve(tmpdir(), 'blindside-work') : resolve(source.BLINDSIDE_PRIVATE_ROOT, profile),
  };
}

export function hostedReviewer(source = process.env) {
  if (!source.BLINDSIDE_REVIEWER_DATABASE_URL) throw new Error('Set the separate reviewer DATABASE URL.');
  const config = environment({...source, BLINDSIDE_ENV:'hosted', DATABASE_URL:source.BLINDSIDE_REVIEWER_DATABASE_URL});
  return {...config, profile:'reviewer', deploymentScope:config.deploymentScope + '/reviewer'};
}
