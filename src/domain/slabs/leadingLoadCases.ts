/**
 * Visit each load as leader, summing all other contributions in input order.
 * Reuse the prefix and evaluate each accompanying term once. Subtracting the
 * leading term from a grand total would lose small contributions to rounding.
 */
export function mapLeadingLoadCases<T, R>(
  loads: readonly T[],
  accompanying: (load: T) => number,
  combine: (leader: T, accompanyingTotal: number) => R,
): R[] {
  if (loads.length === 1) return [combine(loads[0]!, 0)];
  const terms = loads.map((load) => accompanying(load));
  let prefix = 0;
  return loads.map((leader, index) => {
    let total = prefix;
    for (let j = index + 1; j < terms.length; j += 1) {
      total += terms[j]!;
    }
    prefix += terms[index]!;
    return combine(leader, total);
  });
}
