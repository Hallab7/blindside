import { readFile, readdir, mkdir, lstat, writeFile, link, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { parseIntoClientConfig } from 'pg-connection-string';

export async function migrate(client) {
  const dir = new URL('./migrations/', import.meta.url);
  const migrations = (await readdir(dir)).filter((name) => /^\d+[-\w]*\.sql$/.test(name)).sort();
  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock(64012917)');
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_versions (name text PRIMARY KEY, digest text NOT NULL)',
    );
    const applied = new Map(
      (await client.query('SELECT name, digest FROM schema_versions')).rows.map((row) => [
        row.name,
        row.digest,
      ]),
    );
    for (const name of applied.keys()) {
      if (!migrations.includes(name)) throw new Error('The database requires a newer service.');
    }
    for (const name of migrations) {
      const sql = (await readFile(new URL(name, dir), 'utf8')).replaceAll('\r\n', '\n');
      const digest = createHash('sha256').update(sql).digest('hex');
      if (applied.has(name)) {
        if (applied.get(name) !== digest) throw new Error('Applied migration has changed: ' + name);
        continue;
      }
      await client.query(sql);
      await client.query('INSERT INTO schema_versions VALUES ($1, $2)', [name, digest]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function prepareStorage(config) {
  await mkdir(config.storage, { recursive: true, mode: 0o700 });
  if (!(await lstat(config.storage)).isDirectory())
    throw new Error('Private storage must be a real directory.');
  const binding = join(config.storage, '.environment');
  const candidate = join(config.storage, '.binding-' + randomUUID());
  await writeFile(candidate, config.profile, { flag: 'wx', mode: 0o600 });
  try {
    // Publish the complete binding atomically even if two services start together.
    await link(candidate, binding);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  } finally {
    await unlink(candidate);
  }
  if ((await readFile(binding, 'utf8')) !== config.profile)
    throw new Error('Private storage belongs to another environment.');
}

export async function openEnvironment(config) {
  const connection = parseIntoClientConfig(config.databaseUrl);
  if (config.databaseCA) {
    connection.ssl = {
      ...connection.ssl,
      ca: config.databaseCA.replaceAll('\\n', '\n'),
      rejectUnauthorized: true,
    };
  }
  const pool = new pg.Pool(connection);
  pool.hostedMedia = Boolean(config.deploymentScope);
  try {
    const client = await pool.connect();
    try {
      const result = await client.query('SELECT current_user AS role, current_database() AS database');
      if (result.rows[0].role !== (config.databaseRole ?? config.databaseName) || result.rows[0].database !== config.databaseName) {
        throw new Error('Connected database has a different identity.');
      }
      if (pool.hostedMedia) {
        await client.query('BEGIN');
        try {
          await client.query('SELECT pg_advisory_xact_lock(64012917)');
          const {rows} = await client.query("SELECT to_regclass('schema_versions') AS migrations, to_regclass('deployment_binding') AS binding");
          if (rows[0].migrations && !rows[0].binding) throw new Error('Choose a dedicated empty database for the first hosted deployment.');
          await client.query('CREATE TABLE IF NOT EXISTS deployment_binding (singleton boolean PRIMARY KEY CHECK(singleton), scope text NOT NULL)');
          await client.query('INSERT INTO deployment_binding VALUES(true,$1) ON CONFLICT DO NOTHING', [config.deploymentScope]);
          const binding = await client.query('SELECT scope FROM deployment_binding WHERE singleton');
          if (binding.rows[0].scope !== config.deploymentScope) throw new Error('Use a separate database for this deployment environment.');
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        }
        await mkdir(config.storage, {recursive:true, mode:0o700});
      } else {
        await prepareStorage(config);
      }
      await migrate(client);
    } finally {
      client.release();
    }
    return pool;
  } catch (error) {
    await pool.end();
    throw error;
  }
}
