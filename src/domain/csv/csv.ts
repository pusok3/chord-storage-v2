export type CsvParseResult = {
  rows: string[][];
  errors: string[];
};

/**
 * RFC 4180-compatible parser with support for quoted commas, escaped quotes,
 * CRLF/LF, and embedded newlines. A UTF-8 BOM is ignored.
 */
export function parseCsv(input: string): CsvParseResult {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  const errors: string[] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let fieldWasQuoted = false;
  let atFieldStart = true;

  const finishField = () => {
    row.push(field);
    field = '';
    fieldWasQuoted = false;
    atFieldStart = true;
  };

  const finishRow = () => {
    finishField();
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
  };

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else if (char === '\r' && text[index + 1] === '\n') {
        field += '\n';
        index += 1;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && atFieldStart) {
      inQuotes = true;
      fieldWasQuoted = true;
      atFieldStart = false;
      continue;
    }

    if (char === ',') {
      finishField();
      continue;
    }

    if (char === '\n') {
      finishRow();
      continue;
    }

    if (char === '\r') {
      if (text[index + 1] === '\n') index += 1;
      finishRow();
      continue;
    }

    if (char === '"' && !fieldWasQuoted && field.length > 0) {
      errors.push('A quote appeared inside an unquoted CSV field.');
    }

    field += char;
    atFieldStart = false;
  }

  if (inQuotes) {
    errors.push('The CSV has an unterminated quoted field.');
  }

  if (field.length > 0 || row.length > 0 || atFieldStart === false) {
    finishRow();
  }

  return { rows, errors };
}

export type CsvValue = string | number | boolean | null | undefined;

function escapeCsvField(value: CsvValue): string {
  if (value == null) return '';
  const stringValue = String(value);
  if (/[",\r\n]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
}

export function stringifyCsv(
  rows: CsvValue[][],
  options: { eol?: '\r\n' | '\n' } = {},
): string {
  const eol = options.eol ?? '\r\n';
  return rows
    .map((row) => row.map(escapeCsvField).join(','))
    .join(eol);
}
