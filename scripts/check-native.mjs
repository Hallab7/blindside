import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { validateSessionCommand } from '../src/contracts.mjs';

const fixture = JSON.parse(readFileSync('contracts/fixtures/create-session.json'));
const kotlin = JSON.parse(readFileSync('.local/contract-test/kotlin-command.json'));
const swift = process.argv[2];
const codecs = swift ? [kotlin, [swift]] : [kotlin];
let current = fixture;
for (const [executable, ...args] of codecs) {
  const run = (input) => {
    const result = spawnSync(executable, args, { input: JSON.stringify(input), encoding: 'utf8' });
    if (result.error) throw result.error;
    return result;
  };
  const result = run(current);
  assert.equal(result.status, 0, result.stderr);
  current = validateSessionCommand(JSON.parse(result.stdout));
  assert.deepEqual(current, fixture);
  const swapped = structuredClone(fixture);
  swapped.draft.markers[0].offset.unit = 'source_pts';
  for (const invalid of [swapped, { ...fixture, schemaVersion: 2 }]) {
    assert.equal(run(invalid).status, 1, 'Unexpected native decoder result');
  }
}
console.log(
  'Passed round trip and incompatible schema/unit rejection on ' + codecs.length + ' native codec(s).',
);
