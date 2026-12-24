// Reads a species description file: a CSV with one row per mechanism species, like
// mechanisms/species_dictionary.csv. Columns other than the four below are ignored.

export interface SpeciesInfo {
  /** Sum formula, e.g. C5H8; may be empty (lumped or unknown species). */
  formula: string;
  commonName: string;
  category: string;
}

const NAME = 'mechanism_name';
const COLUMNS = { formula: 'formula', commonName: 'common_name', category: 'category' } as const;

/**
 * Parses the CSV text into a map from mechanism name to description. Throws on a missing
 * column, a row with the wrong number of fields, an empty or repeated name, and a name that is
 * not in `declared` (the species of the mechanism). Species without a row are allowed.
 */
export function parseSpeciesDictionary(text: string, declared: Set<string>): Map<string, SpeciesInfo> {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new Error('species dictionary: the file is empty');
  const column = (name: string): number => {
    const index = header.indexOf(name);
    if (index < 0) throw new Error(`species dictionary: no column '${name}'`);
    return index;
  };
  const nameAt = column(NAME);
  const at = { formula: column(COLUMNS.formula), commonName: column(COLUMNS.commonName), category: column(COLUMNS.category) };
  const result = new Map<string, SpeciesInfo>();
  rows.forEach((fields, i) => {
    const line = `species dictionary row ${i + 2}`;
    if (fields.length !== header.length) throw new Error(`${line}: ${fields.length} fields, the header has ${header.length}`);
    const name = fields[nameAt].trim();
    if (name === '') throw new Error(`${line}: empty ${NAME}`);
    if (result.has(name)) throw new Error(`${line}: ${name} appears twice`);
    if (!declared.has(name)) throw new Error(`${line}: ${name} is not a species of the mechanism`);
    result.set(name, { formula: fields[at.formula].trim(), commonName: fields[at.commonName].trim(), category: fields[at.category].trim() });
  });
  return result;
}

/**
 * Splits CSV text into rows of fields (RFC 4180): fields in double quotes may contain commas,
 * line breaks and doubled quotes (""). Accepts \n and \r\n line ends; skips empty lines.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === '') quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (quoted) throw new Error('CSV: a quoted field is not closed');
  row.push(field);
  if (row.length > 1 || row[0] !== '') rows.push(row);
  return rows;
}
