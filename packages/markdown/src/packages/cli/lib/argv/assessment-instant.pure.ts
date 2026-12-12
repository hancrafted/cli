const INSTANT = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|([+-])(\d{2}):(\d{2}))$/;

const MONTH_LENGTHS: readonly number[] = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return MONTH_LENGTHS[month - 1];
}

function within(value: number, low: number, high: number): boolean {
  return value >= low && value <= high;
}

function namesADay(year: string, month: string, day: string): boolean {
  if (!within(Number(month), 1, 12)) return false;
  return within(Number(day), 1, daysInMonth(Number(year), Number(month)));
}

function namesATime(hour: string, minute: string, second: string): boolean {
  return within(Number(hour), 0, 23) && within(Number(minute), 0, 59) && within(Number(second), 0, 59);
}

function namesAnOffset(offsetHour: string | undefined, offsetMinute: string | undefined): boolean {
  if (offsetHour === undefined || offsetMinute === undefined) return true;
  return within(Number(offsetHour), 0, 23) && within(Number(offsetMinute), 0, 59);
}

export function isAssessmentInstant(value: string): boolean {
  const found = INSTANT.exec(value);
  if (found === null) return false;

  const [, year, month, day, hour, minute, second, , offsetHour, offsetMinute] = found;

  return namesADay(year, month, day) && namesATime(hour, minute, second) && namesAnOffset(offsetHour, offsetMinute);
}
