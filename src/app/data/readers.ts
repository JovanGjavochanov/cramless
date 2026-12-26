// The small readers that every check of outside data is built from.
//
// How it works: every reader checks one value, and on a problem it records a
// message with the path ("courses[2].topics[0].estimatedHours: ...") and
// returns a placeholder, so the check can go on and report every problem at
// once. The functions in parse-preset.ts only return a value when there were no
// problems, so a placeholder never reaches the app.
import { IsoDate, LocalTime } from '../core/models';
import { isIsoDate, isLocalTime } from './formats';

type JsonObject = Record<string, unknown>;

export function at(path: string, key: string): string {
  return path === '' ? key : `${path}.${key}`;
}

export function asObject(value: unknown, path: string, errors: string[]): JsonObject | null {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    // Safe: we just checked it's a plain object, and every field is read as unknown.
    return value as JsonObject;
  }
  errors.push(`${path}: expected an object`);
  return null;
}

export function readString(obj: JsonObject, key: string, path: string, errors: string[]): string {
  const value = obj[key];
  if (typeof value === 'string' && value.trim() !== '') {
    return value;
  }
  errors.push(`${at(path, key)}: expected a non-empty string`);
  return '';
}

export function readNumber(
  obj: JsonObject,
  key: string,
  path: string,
  errors: string[],
  min: number,
  max: number,
): number {
  const value = obj[key];
  if (typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max) {
    return value;
  }
  errors.push(`${at(path, key)}: expected a number from ${min} to ${max}`);
  return min;
}

/** A value from a fixed list, e.g. a weekday or a status. */
export function readOneOf<T extends string | number>(
  obj: JsonObject,
  key: string,
  path: string,
  errors: string[],
  allowed: readonly T[],
): T {
  const value = obj[key];
  const match = allowed.find((option) => option === value);
  if (match !== undefined) {
    return match;
  }
  errors.push(`${at(path, key)}: expected one of ${allowed.join(', ')}`);
  return allowed[0];
}

export function readDate(obj: JsonObject, key: string, path: string, errors: string[]): IsoDate {
  const value = obj[key];
  if (isIsoDate(value)) {
    return value;
  }
  errors.push(`${at(path, key)}: expected a date like "2027-01-18"`);
  return '';
}

export function readTime(obj: JsonObject, key: string, path: string, errors: string[]): LocalTime {
  const value = obj[key];
  if (isLocalTime(value)) {
    return value;
  }
  errors.push(`${at(path, key)}: expected a time like "16:00"`);
  return '';
}

/** A list where every item is checked by `parseItem`; items that aren't objects are left out. */
export function readList<T>(
  obj: JsonObject,
  key: string,
  path: string,
  errors: string[],
  parseItem: (value: unknown, path: string, errors: string[]) => T | null,
): T[] {
  const value = obj[key];
  if (!Array.isArray(value)) {
    errors.push(`${at(path, key)}: expected a list`);
    return [];
  }
  return value
    .map((item: unknown, index) => parseItem(item, `${at(path, key)}[${index}]`, errors))
    .filter((item) => item !== null);
}

/** Two items with the same id would be mixed up, so every id may be used once. */
export function checkUniqueIds(items: { id: string }[], path: string, errors: string[]): void {
  const seen = new Set<string>();
  for (const { id } of items) {
    if (seen.has(id)) {
      errors.push(`${path}: duplicate id "${id}"`);
    }
    seen.add(id);
  }
}
