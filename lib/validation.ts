// Validadores livianos para la entrada de las rutas API. Se prefiere esto a
// una libreria de schemas para mantener el proyecto sin dependencias extra.

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Digitos, espacios, guiones y "+" inicial; entre 7 y 15 digitos reales.
const PHONE_REGEX = /^\+?[\d\s-]+$/;

// "YYYY-MM-DD" y que ademas sea una fecha real del calendario.
export function isValidDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) return false;

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// "HH:MM" en formato 24 horas.
export function isValidTimeString(value: unknown): value is string {
  return typeof value === 'string' && TIME_REGEX.test(value);
}

export function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && EMAIL_REGEX.test(value);
}

export function isValidPhone(value: unknown): value is string {
  if (typeof value !== 'string' || !PHONE_REGEX.test(value.trim())) return false;

  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

// Trim + colapso de espacios, con largo minimo/maximo. Devuelve null si no
// es un string valido dentro de los limites.
export function normalizeText(value: unknown, maxLength: number, minLength = 1): string | null {
  if (typeof value !== 'string') return null;

  const normalized = value.trim().replace(/\s+/g, ' ');
  if (normalized.length < minLength || normalized.length > maxLength) return null;

  return normalized;
}

export function normalizeEmail(value: unknown): string | null {
  if (!isValidEmail(value)) return null;
  return value.trim().toLowerCase();
}

// bcrypt solo considera los primeros 72 bytes; se rechazan claves mas largas
// para no dar una falsa sensacion de entropia.
export function isValidPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 8 && value.length <= 72;
}
