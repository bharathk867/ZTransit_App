/**
 * Fast RFC-4180 CSV line parser tailored for GTFS text feeds.
 */

export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line.charCodeAt(i);
    if (inQuotes) {
      if (ch === 34) {
        // '"'
        if (i + 1 < line.length && line.charCodeAt(i + 1) === 34) {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += line[i];
      }
    } else {
      if (ch === 44) {
        // ','
        fields.push(current);
        current = '';
      } else if (ch === 34) {
        inQuotes = true;
      } else if (ch !== 13) {
        // ignore '\r'
        current += line[i];
      }
    }
  }
  fields.push(current);
  return fields;
}

export function stripBom(str: string): string {
  return str.charCodeAt(0) === 0xfeff ? str.slice(1) : str;
}
