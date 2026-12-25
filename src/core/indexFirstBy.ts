/** Preserve Array.find semantics for repeated lookups, including duplicate keys. */
export function indexFirstBy<T>(
  items: readonly T[] | undefined,
  keyOf: (item: T) => string,
): ReadonlyMap<string, T> {
  const index = new Map<string, T>();
  for (const item of items ?? []) {
    const key = keyOf(item);
    if (!index.has(key)) index.set(key, item);
  }
  return index;
}
