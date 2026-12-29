// Source PTS values are in presentation order, relative to the first frame.
// Return the frame displayed at a playhead position, including the first frame.
export function frameAt(times, seconds) {
  let low = 0;
  let high = times.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (times[mid] <= seconds + 0.000001) low = mid + 1;
    else high = mid;
  }
  return Math.max(0, low - 1);
}
