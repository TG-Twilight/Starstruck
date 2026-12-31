import { strToU8, zipSync } from 'fflate';
import { isoDay } from './history';
import { magnitudeOf, profileUrl, type Person } from './people';

const HEADER = [
  'Username',
  'Name',
  'Total Stars',
  'Followers',
  'Magnitude',
  'Top Repo',
  'Top Repo Stars',
  'Company',
  'Location',
  'Starred At',
  'Profile',
  'Status',
];

type Cell = string | number | null;

function rows(people: Person[]): Cell[][] {
  return people.map((p) => {
    const f = p.profile;
    return [
      p.login,
      f?.name ?? null,
      f?.stars ?? null,
      f?.followers ?? null,
      f ? magnitudeOf(f) : null,
      f?.topRepo?.name ?? null,
      f?.topRepo?.stars ?? null,
      f?.company ?? null,
      f?.location ?? null,
      isoDay(new Date(p.starredAt * 1000)),
      profileUrl(p),
      f ? 'ok' : p.failed ? 'failed' : 'pending',
    ];
  });
}

/** Names and companies are free text from strangers; never let a spreadsheet run them as formulas. */
function csvCell(v: Cell): string {
  if (v === null) return '';
  if (typeof v === 'number') return String(v);
  const safe = /^\s*[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(people: Person[]): string {
  // The BOM is what makes Excel read the file as UTF-8.
  return '\uFEFF' + [HEADER, ...rows(people)].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function toJson(repo: string, people: Person[]): string {
  const list = people.map((p) => ({
    login: p.login,
    starredAt: new Date(p.starredAt * 1000).toISOString(),
    ...(p.profile ? { ...p.profile, magnitude: magnitudeOf(p.profile) } : { failed: p.failed }),
  }));
  return JSON.stringify({ repo, exportedAt: new Date().toISOString(), stargazers: list }, null, 2);
}

const xml = (s: string) =>
  s
    // Control characters and unpaired UTF-16 surrogates are illegal in XML 1.0 and make Excel reject the file.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

const columnName = (i: number) => String.fromCharCode(65 + i);

export function toXlsx(people: Person[]): Uint8Array<ArrayBuffer> {
  const sheetRows = [HEADER, ...rows(people)].map((cells, r) => {
    const body = cells
      .map((v, c) => {
        const ref = `${columnName(c)}${r + 1}`;
        const style = r === 0 ? ' s="1"' : '';
        if (v === null) return '';
        if (typeof v === 'number') return `<c r="${ref}"${style}><v>${v}</v></c>`;
        return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
      })
      .join('');
    return `<row r="${r + 1}">${body}</row>`;
  });
  const lastCell = `${columnName(HEADER.length - 1)}${people.length + 1}`;
  const widths = [22, 22, 12, 12, 11, 36, 15, 24, 22, 12, 34, 10];
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pkg = 'http://schemas.openxmlformats.org/package/2006';
  const ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files: Record<string, string> = {
    '[Content_Types].xml': `${head}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${ct}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}.styles+xml"/></Types>`,
    '_rels/.rels': `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Stargazers" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${head}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${head}<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${sheetRows.join('')}</sheetData><autoFilter ref="A1:${lastCell}"/></worksheet>`,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}
