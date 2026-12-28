const us = (n) => Number.isSafeInteger(n) && Math.abs(n) <= 24 * 3600 * 1e6;
export function fitMap(anchors, gaps = []) {
  if (
    !Array.isArray(anchors) ||
    !anchors.length ||
    anchors.length > 2 ||
    anchors.some((a) => !us(a?.periodUs) || !us(a?.sourceUs)) ||
    !Array.isArray(gaps) ||
    gaps.length > 1000 ||
    gaps.some((g) => !Array.isArray(g) || g.length !== 2 || !us(g[0]) || !us(g[1]) || g[0] >= g[1])
  )
    throw new Error('Invalid anchors or recording intervals.');
  const [first, last] = anchors;
  if (last && (last.periodUs <= first.periodUs || last.sourceUs <= first.sourceUs))
    throw new Error('Anchors must increase in both clocks.');
  const numerator = last ? last.sourceUs - first.sourceUs : 1,
    denominator = last ? last.periodUs - first.periodUs : 1;
  if (Math.abs(numerator / denominator - 1) > 0.01)
    throw new Error('Clock drift exceeds one percent. Split or check the segment.');
  return { periodUs: first.periodUs, sourceUs: first.sourceUs, numerator, denominator, gaps };
}

export function sourceAt(map, periodUs) {
  if (!us(periodUs)) throw new Error('Invalid period clock.');
  const delta = BigInt(periodUs - map.periodUs) * BigInt(map.numerator);
  const d = BigInt(map.denominator);
  const units = (delta < 0n ? -1n : 1n) * (((delta < 0n ? -delta : delta) * 2n + d) / (2n * d));
  return map.sourceUs + Number(units);
}

export function coverage(map, start, end, durationUs) {
  const lo = sourceAt(map, start),
    hi = sourceAt(map, end);
  return (
    start <= end && lo >= 0 && hi < durationUs && !map.gaps.some(([from, to]) => from <= hi && to > lo)
  );
}

export function alignmentResult(data) {
  const { a, b, freezeUs, startUs, endUs, check } = data;
  const left = fitMap(a.anchors, a.gaps),
    right = fitMap(b.anchors, b.gaps);
  if (
    ![
      startUs,
      freezeUs,
      endUs,
      a.durationUs,
      b.durationUs,
      check?.periodUs,
      check?.aUs,
      check?.bUs,
    ].every(us) ||
    !(startUs <= freezeUs && freezeUs <= endUs)
  )
    throw new Error('Invalid decision interval or independent check.');
  const observedA = left.periodUs + ((check.aUs - left.sourceUs) * left.denominator) / left.numerator;
  const observedB =
    right.periodUs + ((check.bUs - right.sourceUs) * right.denominator) / right.numerator;
  const residualUs = Math.abs(observedA - observedB);
  const reason =
    !coverage(left, startUs, endUs, a.durationUs) || !coverage(right, startUs, endUs, b.durationUs)
      ? 'gap'
      : !coverage(left, check.periodUs, check.periodUs, a.durationUs) ||
          !coverage(right, check.periodUs, check.periodUs, b.durationUs)
        ? 'gap'
        : check.clear !== true
          ? 'ambiguous'
          : [a, b].some((s) => s.anchors.some((p) => p.periodUs === check.periodUs))
            ? 'reused-anchor'
            : [check.periodUs, observedA, observedB].some((p) => Math.abs(p - freezeUs) > 15e6)
              ? 'distant-check'
              : residualUs > 80000 ||
                  Math.abs(observedA - check.periodUs) > 80000 ||
                  Math.abs(observedB - check.periodUs) > 80000
                ? 'residual'
                : [a, b].some(
                      (s) =>
                        s.anchors.length < 2 ||
                        s.anchors[0].periodUs > freezeUs ||
                        s.anchors[1].periodUs < freezeUs,
                    )
                  ? 'provisional'
                  : null;
  return {
    left,
    right,
    verified: reason === null,
    reason,
    residualUs,
    aUs: sourceAt(left, freezeUs),
    bUs: sourceAt(right, freezeUs),
  };
}

// Input samples are 10 ms energy windows from explicitly permitted audio. A peak proposes an offset only.
export function proposeOffset(a, b, limit = 300) {
  if (!a.length || !b.length) return null;
  const peaks = [];
  const bound = Math.min(limit, Math.floor(Math.min(a.length, b.length) / 3));
  for (let lag = -bound; lag <= bound; lag++) {
    const start = Math.max(0, -lag),
      end = Math.min(a.length, b.length - lag);
    if (end - start < 16) continue;
    let x = 0,
      y = 0,
      xx = 0,
      yy = 0,
      xy = 0;
    for (let i = start; i < end; i++) {
      const v = a[i],
        w = b[i + lag];
      x += v;
      y += w;
      xx += v * v;
      yy += w * w;
      xy += v * w;
    }
    const n = end - start,
      denom = Math.sqrt(Math.max(0, xx - (x * x) / n) * Math.max(0, yy - (y * y) / n));
    if (denom > 1e-8) peaks.push({ lag, score: (xy - (x * y) / n) / denom });
  }
  peaks.sort((l, r) => r.score - l.score);
  const best = peaks[0],
    other = best && peaks.find((p) => Math.abs(p.lag - best.lag) > 2);
  if (!best || best.score < 0.6 || (other && best.score - other.score < 0.08)) return null;
  return { offsetUs: best.lag * 10000, score: best.score };
}
