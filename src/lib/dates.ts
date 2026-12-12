const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function toDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayDateString(): string {
  return toDateString(new Date());
}


/** The first Sunday strictly after the given local date. */
export function nextSundayDateString(from: Date = new Date()): string {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const daysUntilSunday = (7 - date.getDay()) % 7;
  date.setDate(date.getDate() + (daysUntilSunday === 0 ? 7 : daysUntilSunday));
  return toDateString(date);
}

export function parseDateString(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function formatLongDate(value: string): string {
  const date = parseDateString(value);
  return `${WEEKDAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

/** First Sunday after today that does not already have a lineup. */
export function nextAvailableSundayDateString(
  existingDates: Iterable<string>,
  from: Date = new Date(),
): string {
  const taken = new Set(existingDates);
  let candidate = nextSundayDateString(from);
  while (taken.has(candidate)) {
    candidate = nextSundayDateString(parseDateString(candidate));
  }
  return candidate;
}

/** “1st Sunday, December 13, 2026” for Sundays; otherwise normal long date. */
export function formatLineupDate(value: string): string {
  const date = parseDateString(value);
  const long = formatLongDate(value);
  if (date.getDay() !== 0) return long;
  const nth = Math.floor((date.getDate() - 1) / 7) + 1;
  const suffix =
    nth === 1 ? 'st' : nth === 2 ? 'nd' : nth === 3 ? 'rd' : 'th';
  return `${nth}${suffix} ${long}`;
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return `${MONTHS[monthIndex]} ${year}`;
}

export function monthGrid(year: number, monthIndex: number): (string | null)[] {
  const first = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (string | null)[] = [];
  for (let index = 0; index < first.getDay(); index += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(toDateString(new Date(year, monthIndex, day)));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}


export function formatCompactDate(value: string): string {
  const date = parseDateString(value);
  return `${WEEKDAYS[date.getDay()].slice(0, 3).toUpperCase()}, ${MONTHS[date.getMonth()]
    .slice(0, 3)
    .toUpperCase()} ${date.getDate()}`;
}
