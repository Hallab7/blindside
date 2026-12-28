import test from 'node:test';
import assert from 'node:assert/strict';
import {venueInstant,occurrences} from '../src/calendar.mjs';
test('venue schedules preserve wall time and explicitly resolve both DST transitions',()=>{
  assert.equal(venueInstant('2026-03-08T02:30','America/New_York').instant,'2026-03-08T07:00:00Z');
  assert.equal(venueInstant('2026-11-01T01:30','America/New_York','later').instant,'2026-11-01T06:30:00Z');
  assert.equal(venueInstant('2026-11-01T01:30','America/New_York','earlier').instant,'2026-11-01T05:30:00Z');
  assert.deepEqual(occurrences({local:'2026-03-01T10:00',zone:'America/New_York',weeks:2}).map(o=>o.instant),['2026-03-01T15:00:00Z','2026-03-08T14:00:00Z']);
});
