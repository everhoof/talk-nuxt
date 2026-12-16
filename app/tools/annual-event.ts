interface EventDay {
  month: number;
  day: number;
}

export interface AnnualEventDates {
  startsOn: EventDay;
  endsBefore: EventDay;
}

function calendarDay({ month, day }: EventDay) {
  // MMDD preserves calendar order across months without tying the event to a year.
  return month * 100 + day;
}

export function isAnnualEventActiveAt(
  timestamp: number,
  dates: AnnualEventDates,
  mode: string | boolean = 'auto',
): boolean {
  // Nitro can parse runtime overrides as booleans even if the configured default is 'auto'.
  if (mode === true || mode === 'true') return true;
  if (mode !== 'auto') return false;

  const date = new Date(timestamp);
  const today = calendarDay({ month: date.getUTCMonth() + 1, day: date.getUTCDate() });
  const start = calendarDay(dates.startsOn);
  const end = calendarDay(dates.endsBefore);

  if (start <= end) return today >= start && today < end;

  // Seasons such as December to March wrap into the following year.
  return today >= start || today < end;
}
