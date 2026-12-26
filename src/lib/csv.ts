/**
 * One cell. Spreadsheets run text that starts with = + - @ as a formula, and
 * descriptions are typed by people, so those get a leading apostrophe.
 */
function cell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv<Row extends object>(rows: Row[], columns: [keyof Row, string][]): string {
  const lines = [columns.map(([, title]) => cell(title)), ...rows.map((row) => columns.map(([key]) => cell(row[key])))];
  return lines.map((line) => line.join(',')).join('\r\n');
}

export function download(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  URL.revokeObjectURL(url);
}
