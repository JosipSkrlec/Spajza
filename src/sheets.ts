import { gjson } from './google';
import { tr } from './i18n';

/** Thin wrapper around the Google Sheets API. */
export const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
const enc = encodeURIComponent;

export async function getValues(spreadsheetId: string, range: string): Promise<unknown[][]> {
  const res = await gjson<{ values?: unknown[][] }>(`${SHEETS_API}/${spreadsheetId}/values/${enc(range)}`);
  return res.values ?? [];
}

export async function batchGetValues(spreadsheetId: string, ranges: string[]): Promise<unknown[][][]> {
  const qs = ranges.map((r) => `ranges=${enc(r)}`).join('&');
  const res = await gjson<{ valueRanges?: { values?: unknown[][] }[] }>(
    `${SHEETS_API}/${spreadsheetId}/values:batchGet?${qs}`,
  );
  return (res.valueRanges ?? []).map((v) => v.values ?? []);
}

export async function setValues(spreadsheetId: string, range: string, values: unknown[][]): Promise<void> {
  await gjson(`${SHEETS_API}/${spreadsheetId}/values/${enc(range)}?valueInputOption=RAW`, {
    method: 'PUT',
    body: JSON.stringify({ values }),
  });
}

export async function appendValues(spreadsheetId: string, range: string, values: unknown[][]): Promise<void> {
  await gjson(
    `${SHEETS_API}/${spreadsheetId}/values/${enc(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: 'POST', body: JSON.stringify({ values }) },
  );
}

export async function batchUpdate(spreadsheetId: string, requests: unknown[]): Promise<void> {
  await gjson(`${SHEETS_API}/${spreadsheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests }) });
}

/* ---------- Sheet IDs (needed to delete rows) ---------- */

const sheetIds = new Map<string, Map<string, number>>();

async function loadSheetIds(spreadsheetId: string): Promise<Map<string, number>> {
  const meta = await gjson<{ sheets: { properties: { sheetId: number; title: string } }[] }>(
    `${SHEETS_API}/${spreadsheetId}?fields=sheets.properties(sheetId,title)`,
  );
  const map = new Map(meta.sheets.map((s) => [s.properties.title, s.properties.sheetId]));
  sheetIds.set(spreadsheetId, map);
  return map;
}

/** Sheet ID by title; if the sheet does not exist and `create` is true, it is created. */
export async function sheetIdByTitle(spreadsheetId: string, title: string, create = false): Promise<number> {
  let map = sheetIds.get(spreadsheetId) ?? (await loadSheetIds(spreadsheetId));
  if (!map.has(title)) map = await loadSheetIds(spreadsheetId);
  const id = map.get(title);
  if (id !== undefined) return id;
  if (!create) throw new Error(tr().errMissingSheet(title));
  await batchUpdate(spreadsheetId, [{ addSheet: { properties: { title } } }]);
  map = await loadSheetIds(spreadsheetId);
  return map.get(title)!;
}

/**
 * Row number (1-based) where `key` is in column A, or null.
 * Read fresh every time, because the partner may have added/removed rows in the meantime.
 */
export async function findRow(spreadsheetId: string, title: string, key: string): Promise<number | null> {
  const col = await getValues(spreadsheetId, `${title}!A:A`);
  const idx = col.findIndex((r) => String(r[0] ?? '') === key);
  return idx >= 0 ? idx + 1 : null;
}

export async function deleteRow(spreadsheetId: string, title: string, row: number): Promise<void> {
  const sheetId = await sheetIdByTitle(spreadsheetId, title);
  await batchUpdate(spreadsheetId, [
    { deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: row - 1, endIndex: row } } },
  ]);
}
