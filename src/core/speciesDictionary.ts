// Reads a species description file (<stem>.desc.csv): a CSV with one row per species, like
// mechanisms/moguntia.desc.csv. Only mechanism_name is required; the format is in docs/input-files.md.
import { parseFormula } from './formula';
import { parseSmiles } from './structure';

export interface SpeciesInfo {
  /** Sum formula, e.g. C5H8; empty if unknown or meaningless (lumped species, placeholders). */
  formula: string;
  commonName: string;
  /** Chemical class, e.g. "peroxy radical"; free text. */
  chemicalClass: string;
  /** Where the species comes from, e.g. "biogenic"; free text. */
  origin: string;
  /** Whether the species stands for several compounds; null if the file does not say. */
  lumped: boolean | null;
  /** Groups such as NOx or HOx the species belongs to. */
  families: string[];
  /** Structure as SMILES; for a lumped species a representative one. */
  smiles: string;
  notes: string;
}

const NAME = 'mechanism_name';
const KNOWN = [NAME, 'common_name', 'formula', 'class', 'origin', 'lumped', 'families', 'smiles', 'notes'];

/**
 * Parses the CSV text into a map from mechanism name to description. A missing column leaves
 * that field empty. Throws on an unknown column, a row with the wrong number of fields, an empty
 * or repeated name, a name that is not in `declared` (the species of the mechanism), a lumped
 * value other than yes, no or empty, and a formula or SMILES that cannot be read. Species
 * without a row are allowed.
 */
export function parseSpeciesDictionary(text: string, declared: Set<string>): Map<string, SpeciesInfo> {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new Error('species dictionary: the file is empty');
  const columns = header.map((name) => name.trim());
  if (!columns.includes(NAME)) throw new Error(`species dictionary: no column '${NAME}'`);
  const unknown = columns.filter((name) => !KNOWN.includes(name));
  if (unknown.length > 0) throw new Error(`species dictionary: unknown column '${unknown[0]}'; known are ${KNOWN.join(', ')}`);
  const result = new Map<string, SpeciesInfo>();
  rows.forEach((fields, i) => {
    const line = `species dictionary row ${i + 2}`;
    if (fields.length !== columns.length) throw new Error(`${line}: ${fields.length} fields, the header has ${columns.length}`);
    const get = (column: string) => (columns.includes(column) ? fields[columns.indexOf(column)].trim() : '');
    const name = get(NAME);
    if (name === '') throw new Error(`${line}: empty ${NAME}`);
    if (result.has(name)) throw new Error(`${line}: ${name} appears twice`);
    if (!declared.has(name)) throw new Error(`${line}: ${name} is not a species of the mechanism`);
    const lumped = get('lumped');
    if (!['yes', 'no', ''].includes(lumped)) throw new Error(`${line}: lumped is '${lumped}', expected yes, no or empty`);
    try {
      if (get('formula')) parseFormula(get('formula'));
      if (get('smiles')) parseSmiles(get('smiles'));
    } catch (error) {
      throw new Error(`${line}: ${error instanceof Error ? error.message : String(error)}`);
    }
    result.set(name, {
      formula: get('formula'),
      commonName: get('common_name'),
      chemicalClass: get('class'),
      origin: get('origin'),
      lumped: lumped === '' ? null : lumped === 'yes',
      families: get('families').split(';').map((family) => family.trim()).filter(Boolean),
      smiles: get('smiles'),
      notes: get('notes'),
    });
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
