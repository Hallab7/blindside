import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateSessionCommand } from '../src/contracts.mjs';

const original = readFileSync('contracts/fixtures/create-session.json', 'utf8');
test('match keeps venue time, period offset and signed rational frame timestamp', () => {
  const draft = JSON.parse(original);
  assert.equal(validateSessionCommand(draft), draft);
  draft.draft.markers[0].frame.value = -100;
  assert.equal(validateSessionCommand(draft).draft.markers[0].frame.value, -100);
});

for (const [name, edit, code] of [
  [
    'unknown schema',
    (x) => {
      x.schemaVersion = 2;
    },
    'unsupported_schema',
  ],
  [
    'frame clock in period field',
    (x) => {
      x.draft.markers[0].offset.unit = 'source_pts';
    },
  ],
  [
    'unrepresentable timestamp',
    (x) => {
      x.draft.markers[0].frame.value = 2 ** 53;
    },
  ],
  [
    'zero time base',
    (x) => {
      x.draft.markers[0].frame.timeBaseDenominator = 0;
    },
  ],
  [
    'unknown time zone',
    (x) => {
      x.draft.schedule.timeZone = 'Any/Where';
    },
  ],
  [
    'impossible date',
    (x) => {
      x.draft.schedule.localDate = '2026-02-29';
    },
  ],
  [
    'duplicate marker',
    (x) => {
      x.draft.markers.push(x.draft.markers[0]);
    },
  ],
  [
    'spoofed owner',
    (x) => {
      x.ownerId = 'another-player';
    },
  ],
]) {
  test('reject ' + name + ' preserving the submitted draft', () => {
    const command = JSON.parse(original);
    edit(command);
    const before = structuredClone(command);
    assert.throws(() => validateSessionCommand(command), { code: code ?? 'invalid_request' });
    assert.deepEqual(command, before);
  });
}
