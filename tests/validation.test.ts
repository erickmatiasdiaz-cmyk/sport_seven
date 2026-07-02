import { describe, expect, it } from 'vitest';
import {
  isValidDateString,
  isValidTimeString,
  isValidEmail,
  isValidPhone,
  isValidPassword,
  normalizeEmail,
  normalizeText,
} from '@/lib/validation';

describe('isValidDateString', () => {
  it('acepta fechas reales YYYY-MM-DD', () => {
    expect(isValidDateString('2026-07-02')).toBe(true);
    expect(isValidDateString('2024-02-29')).toBe(true); // bisiesto
  });

  it('rechaza formatos y fechas invalidas', () => {
    expect(isValidDateString('02-07-2026')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('2025-02-29')).toBe(false); // no bisiesto
    expect(isValidDateString('2026-07-02T10:00')).toBe(false);
    expect(isValidDateString(20260702)).toBe(false);
    expect(isValidDateString(null)).toBe(false);
  });
});

describe('isValidTimeString', () => {
  it('acepta HH:MM en 24 horas', () => {
    expect(isValidTimeString('00:00')).toBe(true);
    expect(isValidTimeString('18:30')).toBe(true);
    expect(isValidTimeString('23:59')).toBe(true);
  });

  it('rechaza horas invalidas', () => {
    expect(isValidTimeString('24:00')).toBe(false);
    expect(isValidTimeString('18:60')).toBe(false);
    expect(isValidTimeString('8:00')).toBe(false);
    expect(isValidTimeString('18:00:00')).toBe(false);
    expect(isValidTimeString(1800)).toBe(false);
  });
});

describe('email', () => {
  it('valida y normaliza a minusculas', () => {
    expect(isValidEmail('Juan@Example.CL')).toBe(true);
    expect(normalizeEmail('  Juan@Example.CL')).toBe(null); // espacios no pasan el regex crudo
    expect(normalizeEmail('Juan@Example.CL')).toBe('juan@example.cl');
  });

  it('rechaza emails malformados', () => {
    expect(isValidEmail('sin-arroba')).toBe(false);
    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail('a b@c.cl')).toBe(false);
    expect(normalizeEmail(undefined)).toBe(null);
  });
});

describe('isValidPhone', () => {
  it('acepta telefonos chilenos tipicos', () => {
    expect(isValidPhone('+56 9 1234 5678')).toBe(true);
    expect(isValidPhone('912345678')).toBe(true);
    expect(isValidPhone('2-2345-6789')).toBe(true);
  });

  it('rechaza valores fuera de rango o con letras', () => {
    expect(isValidPhone('12345')).toBe(false); // muy corto
    expect(isValidPhone('1234567890123456')).toBe(false); // muy largo
    expect(isValidPhone('fono 912345678')).toBe(false);
    expect(isValidPhone(912345678)).toBe(false);
  });
});

describe('isValidPassword', () => {
  it('exige entre 8 y 72 caracteres', () => {
    expect(isValidPassword('12345678')).toBe(true);
    expect(isValidPassword('1234567')).toBe(false);
    expect(isValidPassword('x'.repeat(72))).toBe(true);
    expect(isValidPassword('x'.repeat(73))).toBe(false);
    expect(isValidPassword(12345678)).toBe(false);
  });
});

describe('normalizeText', () => {
  it('recorta y colapsa espacios', () => {
    expect(normalizeText('  Juan   Pérez  ', 100)).toBe('Juan Pérez');
  });

  it('aplica limites de largo', () => {
    expect(normalizeText('a', 100, 2)).toBe(null);
    expect(normalizeText('x'.repeat(101), 100)).toBe(null);
    expect(normalizeText('   ', 100)).toBe(null);
    expect(normalizeText(42, 100)).toBe(null);
  });
});
