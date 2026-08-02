// Helpers de fecha/hora en la zona horaria del recinto. Todas las fechas de
// reservas se guardan como strings "YYYY-MM-DD" y "HH:MM" interpretados en
// hora de Chile, independiente de donde corra el servidor.

export const APP_TIME_ZONE = 'America/Santiago';

export interface AppDateTime {
  date: string; // YYYY-MM-DD
  minutes: number; // minutos desde medianoche
}

export function getDateStringInAppTimeZone(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function getCurrentDateTimeInAppTimeZone(): AppDateTime {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return {
    date: getDateStringInAppTimeZone(now),
    minutes: Number(values.hour) * 60 + Number(values.minute),
  };
}

export function timeToMinutes(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

function dateToUtcDays(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / (24 * 60 * 60 * 1000);
}

// Minutos que faltan (negativo si ya pasó) desde `now` hasta el inicio de un
// slot. Ambos lados en hora de Chile, por lo que el cálculo es puro.
export function minutesUntilSlot(
  date: string,
  startTime: string,
  now: AppDateTime = getCurrentDateTimeInAppTimeZone()
) {
  const dayDiff = dateToUtcDays(date) - dateToUtcDays(now.date);
  return dayDiff * 24 * 60 + timeToMinutes(startTime) - now.minutes;
}
