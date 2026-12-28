import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const compiler = process.env.KOTLIN_HOME;
if (!compiler) throw new Error('Set KOTLIN_HOME to the Kotlin 2.2.20 compiler directory.');
const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
const dir = resolve('.local/contract-test');
await mkdir(dir, { recursive: true });
const libs = [];
for (const [name, checksum] of Object.entries({
  core: '1f0afa172110e45a7231ef1b44ae8fd84c1ebaff96f3fc3ad68ef8c48120b59c',
  json: 'd94cc34cae39246a1af74fda63f9c4812ce12216ef641d5fa3bbbb539a6922d8',
})) {
  const artifact = 'kotlinx-serialization-' + name + '-jvm';
  const filename = artifact + '-1.9.0.jar';
  const file = join(dir, filename);
  let data;
  try {
    data = await readFile(file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (!data) {
    const response = await fetch(
      'https://repo.maven.apache.org/maven2/org/jetbrains/kotlinx/' + artifact + '/1.9.0/' + filename,
    );
    if (!response.ok) throw new Error('Cannot retrieve ' + filename);
    data = Buffer.from(await response.arrayBuffer());
  }
  if (createHash('sha256').update(data).digest('hex') !== checksum)
    throw new Error('Unexpected bytes for ' + filename);
  await writeFile(file, data);
  libs.push(file);
}
const binary = join(dir, 'roundtrip.jar');
const stdlib = join(compiler, 'lib', 'kotlin-stdlib.jar');
execFileSync(
  java,
  [
    '-cp',
    join(compiler, 'lib', '*'),
    'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler',
    '-kotlin-home',
    compiler,
    '-classpath',
    libs.join(delimiter),
    '-Xplugin=' + join(compiler, 'lib', 'kotlinx-serialization-compiler-plugin.jar'),
    'clients/android/contracts/Contracts.kt',
    'clients/android/contracts/SessionCommandCodec.kt',
    'tests/native/RoundTrip.kt',
    '-d',
    binary,
  ],
  { stdio: 'inherit' },
);
await writeFile(
  join(dir, 'kotlin-command.json'),
  JSON.stringify([java, '-cp', [binary, stdlib, ...libs].join(delimiter), 'RoundTripKt']),
);
