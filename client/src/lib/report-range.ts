export interface ReportDateRange {
  from: string;
  to: string;
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

export function resolveReportDateRange(
  from: string | null | undefined,
  to: string | null | undefined,
  now = new Date(),
): ReportDateRange | null {
  const today = now.toISOString().slice(0, 10);
  const defaultFrom = new Date(now);
  defaultFrom.setUTCDate(defaultFrom.getUTCDate() - 29);
  const resolvedFrom = from || defaultFrom.toISOString().slice(0, 10);
  const resolvedTo = to || today;

  if (
    !isValidDate(resolvedFrom) ||
    !isValidDate(resolvedTo) ||
    resolvedFrom > resolvedTo
  ) {
    return null;
  }

  const days = (
    Date.parse(`${resolvedTo}T00:00:00.000Z`) -
    Date.parse(`${resolvedFrom}T00:00:00.000Z`)
  ) / 86_400_000;
  if (days > 365) return null;

  return { from: resolvedFrom, to: resolvedTo };
}
