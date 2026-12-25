import { isRecord } from "../../core/validation.js";

type JsonRecord = Record<string, unknown>;
type ReadonlyJsonRecord = Readonly<Record<string, unknown>>;

type DefinitionWithId<TDefinition extends Record<string, unknown>> = Readonly<
  TDefinition & { id: string }
>;

export function freezeDefinitions<TDefinition extends Record<string, unknown>>(
  definitions: Record<string, TDefinition>,
): Readonly<Record<string, DefinitionWithId<TDefinition>>> {
  const entries: Array<[string, DefinitionWithId<TDefinition>]> = Object.entries(definitions).map(
    ([id, definition]) => [id, Object.freeze({ id, ...definition })],
  );
  return Object.freeze(Object.fromEntries(entries));
}

export function cloneRecord(value: ReadonlyJsonRecord): JsonRecord {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new Error("Unable to clone a non-serializable value.");
  }
  const parsed: unknown = JSON.parse(serialized);
  if (!isRecord(parsed)) {
    throw new Error("Expected a serializable object.");
  }
  return parsed;
}

export function finitePositive(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a finite positive number.`);
  }

  return value;
}

export function finiteNonNegative(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a finite non-negative number.`);
  }

  return value;
}

export function nonEmptyString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} must be a non-empty string.`);
  }

  return value.trim();
}
