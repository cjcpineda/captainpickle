/** A small .xlsx writer: one styled sheet, set to print on a single landscape page. Runs in the browser. */

export type CellStyle = { fill?: string; bold?: boolean; size?: number; center?: boolean; border?: boolean };

/** Rows and columns count from 1. `span` merges the cell across that many columns. */
export type Cell = { row: number; col: number; value: string | number; style?: CellStyle; span?: number };

export type Sheet = { name: string; widths: number[]; cells: Cell[] };

const HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const CONTENT = "application/vnd.openxmlformats-officedocument.spreadsheetml";

export function buildXlsx(sheet: Sheet): Uint8Array<ArrayBuffer> {
  // A merged cell needs every cell it covers to exist, or its border is only drawn on the first one.
  const cells = sheet.cells.flatMap((c) =>
    Array.from({ length: c.span ?? 1 }, (_, i): Cell => (i === 0 ? c : { ...c, col: c.col + i, value: "", span: 1 })),
  );
  const styles = [...new Set(["{}", ...cells.map((c) => JSON.stringify(c.style ?? {}))])];

  return zip({
    "[Content_Types].xml": `${HEADER}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CONTENT}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${CONTENT}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${CONTENT}.styles+xml"/></Types>`,
    "_rels/.rels": `${HEADER}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${HEADER}<workbook ${MAIN} xmlns:r="${OFFICE}"><sheets><sheet name="${escapeXml(sheet.name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${HEADER}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${OFFICE}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": stylesXml(styles.map((s) => JSON.parse(s) as CellStyle)),
    "xl/worksheets/sheet1.xml": sheetXml(sheet.widths, cells, styles),
  });
}

function sheetXml(widths: number[], cells: Cell[], styles: string[]): string {
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  const rows = [...Map.groupBy(cells, (c) => c.row)]
    .sort(([a], [b]) => a - b)
    .map(([row, inRow]) => `<row r="${row}">${inRow.sort((a, b) => a.col - b.col).map((c) => cellXml(c, styles)).join("")}</row>`)
    .join("");
  const merges = cells
    .filter((c) => (c.span ?? 1) > 1)
    .map((c) => `<mergeCell ref="${ref(c.row, c.col)}:${ref(c.row, c.col + c.span! - 1)}"/>`);
  const merged = merges.length > 0 ? `<mergeCells count="${merges.length}">${merges.join("")}</mergeCells>` : "";
  return `${HEADER}<worksheet ${MAIN}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols>${cols}</cols><sheetData>${rows}</sheetData>${merged}<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.4" bottom="0.4" header="0" footer="0"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="1"/></worksheet>`;
}

function cellXml({ row, col, value, style }: Cell, styles: string[]): string {
  const at = `r="${ref(row, col)}" s="${styles.indexOf(JSON.stringify(style ?? {}))}"`;
  if (typeof value === "number") return `<c ${at}><v>${value}</v></c>`;
  return value === "" ? `<c ${at}/>` : `<c ${at} t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
}

/** One font, fill and cell format per style, so a style's index is the same in all three lists. */
function stylesXml(styles: CellStyle[]): string {
  const fonts = styles.map((s) => `<font>${s.bold ? "<b/>" : ""}<sz val="${s.size ?? 11}"/><name val="Arial"/></font>`);
  const fills = styles.map((s) =>
    s.fill ? `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/></patternFill></fill>` : '<fill><patternFill patternType="none"/></fill>',
  );
  // Excel reserves fills 0 and 1, so ours start at 2.
  const reserved = '<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>';
  const line = (side: string) => `<${side} style="thin"><color rgb="FF999999"/></${side}>`;
  const formats = styles.map(
    (s, i) =>
      `<xf numFmtId="0" fontId="${i}" fillId="${i + 2}" borderId="${s.border ? 1 : 0}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${s.center ? ' horizontal="center"' : ""}/></xf>`,
  );
  return `${HEADER}<styleSheet ${MAIN}><fonts count="${fonts.length}">${fonts.join("")}</fonts><fills count="${fills.length + 2}">${reserved}${fills.join("")}</fills><borders count="2"><border/><border>${["left", "right", "top", "bottom"].map(line).join("")}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${formats.length}">${formats.join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

/** (3, 2) → "B3". One letter is plenty: sheets here are far narrower than 26 columns. */
const ref = (row: number, col: number) => `${String.fromCharCode(64 + col)}${row}`;

const escapeXml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/** An .xlsx file is a zip of XML files. They're stored uncompressed, which keeps this simple. */
function zip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const body: number[] = [];
  const directory: number[] = [];
  const u16 = (n: number) => [n & 255, (n >>> 8) & 255];
  const u32 = (n: number) => [...u16(n), ...u16(n >>> 16)];
  const DATE = [0, 0, 0x21, 0]; // midnight, Jan 1 1980: the earliest date a zip can hold

  for (const [path, text] of Object.entries(files)) {
    const name = new TextEncoder().encode(path);
    const data = new TextEncoder().encode(text);
    const info = [20, 0, 0, 0, 0, 0, ...DATE, ...u32(crc32(data)), ...u32(data.length), ...u32(data.length), ...u16(name.length), 0, 0];
    directory.push(0x50, 0x4b, 1, 2, 20, 0, ...info, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(body.length), ...name);
    body.push(0x50, 0x4b, 3, 4, ...info, ...name);
    for (const byte of data) body.push(byte);
  }

  const count = u16(Object.keys(files).length);
  const end = [0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...count, ...count, ...u32(directory.length), ...u32(body.length), 0, 0];
  return new Uint8Array([...body, ...directory, ...end]);
}

/** The checksum a zip needs for each file. */
function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}
