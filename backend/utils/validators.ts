/**
 * Input validation & GPS coordinate validation helpers.
 */

export function parsePositiveInt(
  raw: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const num = Number.parseInt(String(raw), 10);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function sanitizeSearchQuery(raw: unknown, maxLen = 100): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

export function sanitizeIdentifier(raw: unknown, maxLen = 80): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, maxLen);
  // GTFS IDs use alphanumeric, underscore, hyphen, dot, colon, slash
  if (!/^[A-Za-z0-9_.\-:/ ]+$/.test(trimmed)) return '';
  return trimmed;
}

export interface GpsValidationResult {
  valid: boolean;
  inChennaiBounds: boolean;
  lat: number;
  lon: number;
}

export function validateGpsCoordinates(
  rawLat: unknown,
  rawLon: unknown
): GpsValidationResult {
  const lat = typeof rawLat === 'number' ? rawLat : Number(rawLat);
  const lon = typeof rawLon === 'number' ? rawLon : Number(rawLon);

  const valid =
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180 &&
    !(Math.abs(lat) < 0.0001 && Math.abs(lon) < 0.0001);

  const inChennaiBounds =
    valid && lat >= 12.2 && lat <= 13.8 && lon >= 79.4 && lon <= 80.6;

  return { valid, inChennaiBounds, lat, lon };
}
