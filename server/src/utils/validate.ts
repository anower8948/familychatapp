/** Tiny validation helpers — enough for this app without an extra dependency. */

export function isNonEmptyString(v: unknown, max = 1000): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= max;
}

export function isOptionalString(v: unknown, max = 1000): boolean {
  return v === undefined || v === null || (typeof v === 'string' && v.length <= max);
}

export function isObjectId(v: unknown): v is string {
  return typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v);
}

export function isValidUsername(v: unknown): v is string {
  return typeof v === 'string' && /^[a-z0-9_.]{3,30}$/.test(v);
}

export function isValidPassword(v: unknown): v is string {
  return typeof v === 'string' && v.length >= 6 && v.length <= 128;
}
