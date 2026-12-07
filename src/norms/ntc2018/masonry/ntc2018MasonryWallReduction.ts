// New implementation of NTC 2018 Table 4.5.III. No data are read from a runtime corpus.
// NTC 2018 § 4.5.6.2 permits linear interpolation and forbids extrapolation.
const SLENDERNESS = [0, 5, 10, 15, 20] as const;
const ECCENTRICITY = [0, 0.5, 1, 1.5, 2] as const;
const PHI: readonly (readonly (number | null)[])[] = [
  [1, 0.74, 0.59, 0.44, 0.33],
  [0.97, 0.71, 0.55, 0.39, 0.27],
  [0.86, 0.61, 0.45, 0.27, 0.16],
  [0.69, 0.48, 0.32, 0.17, null],
  [0.53, 0.36, 0.23, null, null],
];

function bracket(values: readonly number[], target: number): [number, number] | null {
  if (!Number.isFinite(target) || target < values[0]! || target > values[values.length - 1]!) {
    return null;
  }
  const exact = values.indexOf(target);
  if (exact >= 0) return [exact, exact];
  for (let index = 0; index < values.length - 1; index += 1) {
    if (target > values[index]! && target < values[index + 1]!) return [index, index + 1];
  }
  return null;
}

function interpolateRow(row: readonly (number | null)[], m: number): number | null {
  const indices = bracket(ECCENTRICITY, m);
  if (indices === null) return null;
  const [i, j] = indices;
  const lower = row[i];
  const upper = row[j];
  if (lower == null || upper == null) return null;
  if (i === j) return lower;
  return lower + ((upper - lower) * (m - ECCENTRICITY[i]!)) / (ECCENTRICITY[j]! - ECCENTRICITY[i]!);
}

/** Returns null outside the tabulated interpolation domain, including empty cells. */
export function ntc2018MasonryWallPhi(lambda: number, m: number): number | null {
  const indices = bracket(SLENDERNESS, lambda);
  if (indices === null) return null;
  const [i, j] = indices;
  const lower = interpolateRow(PHI[i]!, m);
  const upper = interpolateRow(PHI[j]!, m);
  if (lower === null || upper === null) return null;
  if (i === j) return lower;
  return (
    lower + ((upper - lower) * (lambda - SLENDERNESS[i]!)) / (SLENDERNESS[j]! - SLENDERNESS[i]!)
  );
}

/** NTC 2018 Table 4.5.II partial factor for the declared execution and unit classes. */
export function ntc2018MasonryGammaM(
  executionClass: 1 | 2,
  elementCategory: "I" | "II",
  mortarSpecification: "performance" | "prescribed",
): number {
  if (executionClass !== 1 && executionClass !== 2) {
    throw new Error("NTC 2018 masonry execution class must be 1 or 2.");
  }
  if (elementCategory === "II") return executionClass === 1 ? 2.5 : 3;
  if (elementCategory !== "I") {
    throw new Error("NTC 2018 masonry unit category must be I or II.");
  }
  if (mortarSpecification === "performance") return executionClass === 1 ? 2 : 2.5;
  if (mortarSpecification === "prescribed") return executionClass === 1 ? 2.2 : 2.7;
  throw new Error("NTC 2018 masonry mortar specification must be performance or prescribed.");
}
