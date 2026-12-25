declare const __BUILD_DATE__: string | undefined;

export const SHANGHAI_TIME_ZONE = 'Asia/Shanghai';

export type DateParts = {
  readonly year: number;
  readonly month: number;
  readonly day: number;
};

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const shanghaiPartsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: SHANGHAI_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

function parsePlainDate(value: string): DateParts | null {
  const match = ISO_DATE_RE.exec(value);
  if (!match?.[1] || !match[2] || !match[3]) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  const valid =
    check.getUTCFullYear() === year &&
    check.getUTCMonth() + 1 === month &&
    check.getUTCDate() === day;
  return valid ? { year, month, day } : null;
}

function partsFromEpochMs(ms: number): DateParts | null {
  if (Number.isNaN(ms)) return null;
  const values = new Map<string, number>();
  for (const part of shanghaiPartsFormatter.formatToParts(new Date(ms))) {
    if (part.type === 'year' || part.type === 'month' || part.type === 'day') {
      values.set(part.type, Number(part.value));
    }
  }
  const year = values.get('year');
  const month = values.get('month');
  const day = values.get('day');
  return year && month && day ? { year, month, day } : null;
}

export function shanghaiDateParts(
  input: string | Date | number | null | undefined,
): DateParts | null {
  if (input == null) return null;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (ISO_DATE_RE.test(trimmed)) return parsePlainDate(trimmed);
  }
  const ms =
    input instanceof Date
      ? input.getTime()
      : typeof input === 'number'
        ? input
        : Date.parse(input);
  return partsFromEpochMs(ms);
}

export function formatShanghaiIsoDate(
  input: string | Date | number | null | undefined,
): string | null {
  const parts = shanghaiDateParts(input);
  if (!parts) return null;
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

export function formatChineseDate(
  input: string | Date | number | null | undefined,
): string | null {
  const parts = shanghaiDateParts(input);
  if (!parts) return null;
  return `${parts.year} 年 ${parts.month} 月 ${parts.day} 日`;
}

export function formatCopyrightYears(
  buildDate: string | Date | number,
  startYear: number,
): string {
  const parts = shanghaiDateParts(buildDate);
  const endYear = parts?.year ?? startYear;
  if (endYear <= startYear) return String(startYear);
  return `${startYear} - ${endYear}`;
}

export const BUILD_DATE: string =
  (typeof __BUILD_DATE__ === 'string'
    ? formatShanghaiIsoDate(__BUILD_DATE__)
    : null) ??
  formatShanghaiIsoDate(new Date()) ??
  '2026-01-01';
