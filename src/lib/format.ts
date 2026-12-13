export function formatRM(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  return `RM ${rounded.toLocaleString('en-MY')}`;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '';
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDisplayTime(isoTimestamp: string): string {
  if (!isoTimestamp) return '';
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return isoTimestamp;
  return dt
    .toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
    .toLowerCase();
}

export function formatDisplayDateTime(isoTimestamp: string): string {
  if (!isoTimestamp) return '';
  return `${formatDisplayDate(isoTimestamp)}, ${formatDisplayTime(isoTimestamp)}`;
}

export function formatDuration(startIso?: string, endIso?: string): string {
  if (!startIso) return '0 min';
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const mins = Math.max(1, Math.round((end - start) / 60000));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}h ${rem}m`;
}
