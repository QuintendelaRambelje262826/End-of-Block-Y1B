/**
 * Small statistics helpers for the track record. Pure functions, unit tested.
 */

/**
 * Wilson score interval for a share of successes, 95% by default. Better than "p plus or minus 2 standard
 * errors" for small samples and for shares near 0 or 1 (Wilson 1927; Brown, Cai and DasGupta 2001).
 */
export function wilson(successes: number, n: number, z = 1.96): [number, number] {
  if (n <= 0) return [0, 1];
  const p = successes / n;
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denominator;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denominator;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

/** True when two ranges share any part. */
export function rangesOverlap(a: readonly [number, number], b: readonly [number, number]): boolean {
  return a[0] <= b[1] && b[0] <= a[1];
}
