import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtempSync, writeFileSync, rmSync, readFileSync, openSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';

// Use a disposable cluster. Never migrate the machine's existing databases.
const dir = mkdtempSync(join(tmpdir(), 'blindside-pg-'));
const data = join(dir, 'data');
const passwordFile = join(dir, 'password');
const log = join(dir, 'postgres.log');
const password = randomBytes(24).toString('hex');
const tool = (name) => (process.env.PG_BIN ? join(process.env.PG_BIN, name) : name);
const probe = createServer();
await new Promise((resolve, reject) => probe.once('error', reject).listen(0, '127.0.0.1', resolve));
const { port } = probe.address();
await new Promise((resolve) => probe.close(resolve));

function run(name, args) {
  const output = join(dir, 'control.log');
  const fd = openSync(output, 'a');
  try {
    // A Windows postmaster can inherit pg_ctl's pipes and keep the parent waiting for EOF.
    const result = spawnSync(tool(name), args, { stdio: ['ignore', fd, fd], windowsHide: true });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(readFileSync(output, 'utf8'));
  } finally {
    closeSync(fd);
  }
}

let started = false;
try {
  writeFileSync(passwordFile, password, { mode: 0o600 });
  run('initdb', [
    '-D',
    data,
    '-U',
    'blindside_test',
    '--pwfile',
    passwordFile,
    '-A',
    'scram-sha-256',
    '--no-locale',
    '-E',
    'UTF8',
  ]);
  rmSync(passwordFile);
  run('pg_ctl', ['-D', data, '-l', log, '-o', '-h 127.0.0.1 -p ' + port, '-w', 'start']);
  started = true;
  const result = spawnSync(process.execPath, ['--test', 'tests/*.test.mjs'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      BLINDSIDE_TEST_DATABASE_URL:
        'postgresql://blindside_test:' + password + '@127.0.0.1:' + port + '/postgres',
    },
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} catch (error) {
  try {
    console.error(readFileSync(log, 'utf8'));
  } catch {}
  throw error;
} finally {
  if (started) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
  rmSync(dir, { recursive: true, force: true });
}
