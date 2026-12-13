import type { TrackedApplication } from '../types/internpilot.ts';

const CSV_COLUMNS: Array<{ label: string; value: (item: TrackedApplication) => string | number | undefined }> = [
  { label: 'Company', value: (item) => item.company },
  { label: 'Role', value: (item) => item.role },
  { label: 'Fit Score', value: (item) => item.score },
  { label: 'Status', value: (item) => item.status },
  { label: 'Deadline', value: (item) => item.deadline },
  { label: 'Follow-up Date', value: (item) => item.followUpDate },
  { label: 'Job Link', value: (item) => item.jobLink },
  { label: 'Notes', value: (item) => item.notes },
  { label: 'Created At', value: (item) => item.createdAt },
  { label: 'Updated At', value: (item) => item.updatedAt },
];

function escapeCsvCell(value: string | number | undefined): string {
  const raw = String(value ?? '');
  // Prefix formula-like values so spreadsheet software treats untrusted text as text.
  const safe = /^[\t\r\n ]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildTrackerCsv(applications: TrackedApplication[]): string {
  const header = CSV_COLUMNS.map((column) => escapeCsvCell(column.label)).join(',');
  const rows = applications.map((item) =>
    CSV_COLUMNS.map((column) => escapeCsvCell(column.value(item))).join(',')
  );
  return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
}

export function downloadTrackerCsv(applications: TrackedApplication[]): void {
  if (typeof window === 'undefined' || typeof URL.createObjectURL !== 'function') return;
  const csv = buildTrackerCsv(applications);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'internpilot-application-tracker.csv';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
