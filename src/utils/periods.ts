import type { RecurrenceFrequency, StatisticsPeriod } from '../models/types.ts';

export function parseAmount(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const [wholePart, decimalPart = ''] = normalized.split('.');
  const cents = Number(wholePart + decimalPart.padEnd(2, '0'));

  if (!Number.isSafeInteger(cents) || cents <= 0) {
    return null;
  }

  return cents;
}

export function getTodayIso(): string {
  const now = new Date();
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function parseIsoDate(value: string): Date {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  const validFormat = /^\d{4}-\d{2}-\d{2}$/.test(value);

  if (!validFormat || !Number.isFinite(parsed.getTime()) || formatIsoDate(parsed) !== value) {
    throw new Error('Date invalide. Utilisez le format AAAA-MM-JJ.');
  }

  return parsed;
}

export function addUtcDays(date: Date, count: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + count);
  return next;
}

export function getPeriodRange(period: StatisticsPeriod, anchorDate: string) {
  const start = parseIsoDate(anchorDate);
  let end = new Date(start.getTime());

  if (period === 'week') {
    const mondayOffset = (start.getUTCDay() + 6) % 7;
    start.setUTCDate(start.getUTCDate() - mondayOffset);
    end = addUtcDays(start, 6);
  } else if (period === 'month') {
    start.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
  } else if (period === 'year') {
    start.setUTCMonth(0, 1);
    end.setUTCMonth(11, 31);
  }

  // Bornage aux dates ISO sur 4 chiffres acceptées par SQLite.
  if (start.getUTCFullYear() < 0) {
    start.setTime(parseIsoDate('0000-01-01').getTime());
  }
  if (end.getUTCFullYear() > 9999) {
    end.setTime(parseIsoDate('9999-12-31').getTime());
  }

  const days = 1 + (end.getTime() - start.getTime()) / 86400000;
  return {
    from: formatIsoDate(start),
    to: formatIsoDate(end),
    days,
  };
}

export function getNextDueDate(
  currentDue: string,
  frequency: RecurrenceFrequency,
  startDate: string,
): string {
  const dueDate = parseIsoDate(currentDue);

  if (frequency === 'weekly') {
    return formatIsoDate(addUtcDays(dueDate, 7));
  }

  const targetMonthEnd = new Date(dueDate.getTime());
  targetMonthEnd.setUTCMonth(targetMonthEnd.getUTCMonth() + 2, 0);

  const originalDay = parseIsoDate(startDate).getUTCDate();
  const clampedDay = Math.min(originalDay, targetMonthEnd.getUTCDate());
  dueDate.setUTCMonth(dueDate.getUTCMonth() + 1, clampedDay);

  return formatIsoDate(dueDate);
}
