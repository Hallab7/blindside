import { Temporal } from '@js-temporal/polyfill';

export function venueInstant(local, zone, fold = 'earlier') {
  if (!['earlier', 'later'].includes(fold))
    throw new RangeError('Choose the earlier or later occurrence.');
  let wall = Temporal.PlainDateTime.from(local);
  for (let minutes = 0; minutes <= 1440; minutes++, wall = wall.add({ minutes: 1 })) {
    const earlier = wall.toZonedDateTime(zone, { disambiguation: 'earlier' });
    if (!earlier.toPlainDateTime().equals(wall)) continue;
    const chosen =
      fold === 'earlier' ? earlier : wall.toZonedDateTime(zone, { disambiguation: 'later' });
    return { instant: chosen.toInstant().toString(), local: wall.toString(), shiftMinutes: minutes };
  }
  throw new RangeError('No available local minute.');
}
export function occurrences({ local, zone, fold, weeks }) {
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) throw new RangeError('Choose 1 to 52 weeks.');
  const first = Temporal.PlainDateTime.from(local);
  return Array.from({ length: weeks }, (_, index) =>
    venueInstant(first.add({ weeks: index }).toString(), zone, fold),
  );
}
