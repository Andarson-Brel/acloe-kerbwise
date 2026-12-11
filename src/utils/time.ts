// Due times are shown in London time, never the phone's own zone or clock.
//
// Observed in --real mode: Instagram orders send `scheduledAt` without a time zone
// ("2026-12-11T11:30:00"). `new Date()` would read that in the phone's zone, so a courier whose
// phone is set elsewhere would see the wrong hour. A time with no zone is taken as London
// wall-clock time, which is what the business runs on. This is an assumption to confirm with
// Kerbwise (see DECISIONS.md).

export interface LondonTime {
  /** Calendar date in London, YYYY-MM-DD. */
  dateKey: string;
  /** 24-hour clock in London, HH:MM. */
  hhmm: string;
  hour: number;
}

const NO_ZONE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?$/;

const pad = (n: number) => String(n).padStart(2, '0');

function partsInLondon(date: Date): LondonTime | null {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    const hour = parseInt(get('hour'), 10);
    if (Number.isNaN(hour)) return null;
    return { dateKey: `${get('year')}-${get('month')}-${get('day')}`, hhmm: `${pad(hour)}:${get('minute')}`, hour };
  } catch {
    // No time-zone data: fall back to UTC, which equals London time for half the year.
    const hour = date.getUTCHours();
    return {
      dateKey: `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`,
      hhmm: `${pad(hour)}:${pad(date.getUTCMinutes())}`,
      hour,
    };
  }
}

/** London date and time for an API timestamp, or null if it is missing or invalid. */
export function londonTime(iso: string | null): LondonTime | null {
  if (!iso) return null;
  const naive = NO_ZONE.exec(iso);
  if (naive) {
    const [, y, mo, d, h, mi] = naive;
    const hour = Number(h);
    const check = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
    if (hour > 23 || Number(mi) > 59 || check.getUTCDate() !== Number(d) || check.getUTCMonth() !== Number(mo) - 1) {
      return null;
    }
    return { dateKey: `${y}-${mo}-${d}`, hhmm: `${h}:${mi}`, hour };
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return partsInLondon(date);
}

/** London calendar date (YYYY-MM-DD) for an HTTP Date header, or null. */
export function londonDateFromHttpDate(header: string | null | undefined): string | null {
  if (!header) return null;
  const date = new Date(header);
  if (Number.isNaN(date.getTime())) return null;
  return partsInLondon(date)?.dateKey ?? null;
}

/** "Thu 10 Dec" for a YYYY-MM-DD date key. */
export function formatDay(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  try {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
      .format(date)
      .replace(',', '');
  } catch {
    return dateKey;
  }
}

/**
 * The day to show next to a due time when it is not the server's today, else null.
 * `serverToday` comes from the API's Date header, so the phone's clock is never used.
 */
export function otherDayLabel(t: LondonTime | null, serverToday: string | null): string | null {
  if (!t || !serverToday || t.dateKey === serverToday) return null;
  return formatDay(t.dateKey);
}
