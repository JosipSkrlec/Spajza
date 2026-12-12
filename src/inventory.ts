import { gjson } from './google';
import { normalizeDate } from './dates';
import { SHEETS_API, appendValues, batchUpdate, deleteRow, findRow, getValues, setValues } from './sheets';
import { PHOTOS_SHEET, deletePhoto } from './photos';

/**
 * The "database" is a single Google Sheet in a "Spajza" folder on the Drive of the user who created it:
 *  - sheet "Items":    one row = one product
 *  - sheet "Photos":   downscaled photos (JPEG as base64 text, split across several cells)
 *  - sheet "Settings": key / value
 * Everything lives in ONE file, so sharing that one spreadsheet is all a partner needs.
 */

/** App name, also used as the name of the folder and spreadsheet on Drive. */
export const APP_NAME = 'Spajza';

export type Category = 'fridge' | 'freezer' | 'pantry' | 'other';

export const CATEGORIES: { key: Category; label: string; icon: string }[] = [
  { key: 'fridge', label: 'Fridge', icon: '🧊' },
  { key: 'freezer', label: 'Freezer', icon: '❄️' },
  { key: 'pantry', label: 'Pantry', icon: '🥫' },
  { key: 'other', label: 'Other', icon: '📦' },
];

export function categoryInfo(key: string) {
  return CATEGORIES.find((c) => c.key === key) ?? CATEGORIES[3];
}

export interface Item {
  id: string;
  name: string;
  category: Category;
  quantity: string;
  expiry: string; // YYYY-MM-DD or ''
  photoId: string; // photo key in the "Photos" sheet, or ''
  addedBy: string;
  addedAt: string;
  note: string;
}

export interface Settings {
  rootFolderId: string;
  warnDays: number;
}

const ITEMS = 'Items';
const SETTINGS = 'Settings';
const HEADERS = ['ID', 'Name', 'Category', 'Quantity', 'Expiry', 'Photo', 'Added by', 'Added on', 'Note'];
const LAST_COL = 'I';

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

function itemToRow(i: Item): string[] {
  return [i.id, i.name, i.category, i.quantity, i.expiry, i.photoId, i.addedBy, i.addedAt, i.note];
}

function rowToItem(r: unknown[]): Item {
  const s = (k: number) => (r[k] === undefined || r[k] === null ? '' : String(r[k]));
  const cat = s(2).toLowerCase();
  return {
    id: s(0),
    name: s(1),
    category: (CATEGORIES.some((c) => c.key === cat) ? cat : 'other') as Category,
    quantity: s(3),
    expiry: normalizeDate(s(4)),
    photoId: s(5),
    addedBy: s(6),
    addedAt: s(7),
    note: s(8),
  };
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ---------- Creation and settings ---------- */

async function createDriveFile(meta: Record<string, unknown>): Promise<string> {
  const res = await gjson<{ id: string }>(`${DRIVE_API}?fields=id`, { method: 'POST', body: JSON.stringify(meta) });
  return res.id;
}

export async function createInventory(): Promise<string> {
  const rootFolderId = await createDriveFile({ name: APP_NAME, mimeType: FOLDER_MIME });
  const spreadsheetId = await createDriveFile({
    name: APP_NAME,
    mimeType: 'application/vnd.google-apps.spreadsheet',
    parents: [rootFolderId],
  });

  const meta = await gjson<{ sheets: { properties: { sheetId: number } }[] }>(
    `${SHEETS_API}/${spreadsheetId}?fields=sheets.properties(sheetId)`,
  );
  await batchUpdate(spreadsheetId, [
    {
      updateSheetProperties: {
        properties: { sheetId: meta.sheets[0].properties.sheetId, title: ITEMS, gridProperties: { frozenRowCount: 1 } },
        fields: 'title,gridProperties.frozenRowCount',
      },
    },
    { addSheet: { properties: { title: PHOTOS_SHEET } } },
    { addSheet: { properties: { title: SETTINGS } } },
  ]);

  await gjson(`${SHEETS_API}/${spreadsheetId}/values:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'RAW',
      data: [
        { range: `${ITEMS}!A1:${LAST_COL}1`, values: [HEADERS] },
        {
          range: `${SETTINGS}!A1:B2`,
          values: [
            ['folderId', rootFolderId],
            ['warnDays', '3'],
          ],
        },
      ],
    }),
  });

  return spreadsheetId;
}

export async function loadSettings(spreadsheetId: string): Promise<Settings> {
  const rows = await getValues(spreadsheetId, `${SETTINGS}!A1:B50`);
  const map = new Map(rows.map((r) => [String(r[0] ?? '').trim(), String(r[1] ?? '').trim()]));
  const warn = parseInt(map.get('warnDays') ?? '', 10);
  return {
    rootFolderId: map.get('folderId') ?? '',
    warnDays: Number.isFinite(warn) && warn >= 0 ? warn : 3,
  };
}

export async function saveSetting(spreadsheetId: string, key: string, value: string): Promise<void> {
  const row = await findRow(spreadsheetId, SETTINGS, key);
  if (row) await setValues(spreadsheetId, `${SETTINGS}!B${row}`, [[value]]);
  else await appendValues(spreadsheetId, `${SETTINGS}!A:B`, [[key, value]]);
}

/**
 * Shares the spreadsheet with a partner as an editor (Google sends them an email).
 * The folder is shared too, so it shows up on their Drive; if that fails (e.g. a non-owner is sharing), it does not matter.
 */
export async function shareWith(settings: Settings | null, spreadsheetId: string, email: string): Promise<void> {
  const body = JSON.stringify({ role: 'writer', type: 'user', emailAddress: email.trim() });
  await gjson(`${DRIVE_API}/${spreadsheetId}/permissions?sendNotificationEmail=true&fields=id`, { method: 'POST', body });
  if (settings?.rootFolderId) {
    try {
      await gjson(`${DRIVE_API}/${settings.rootFolderId}/permissions?sendNotificationEmail=false&fields=id`, {
        method: 'POST',
        body,
      });
    } catch {
      /* not important */
    }
  }
}

/* ---------- Items ---------- */

export async function listItems(spreadsheetId: string): Promise<Item[]> {
  const rows = await getValues(spreadsheetId, `${ITEMS}!A2:${LAST_COL}`);
  return rows.filter((r) => r[0] && r[1]).map(rowToItem);
}

async function requireRow(spreadsheetId: string, id: string): Promise<number> {
  const row = await findRow(spreadsheetId, ITEMS, id);
  if (!row || row < 2) throw new Error('This item no longer exists (someone may have removed it). Refresh the list.');
  return row;
}

export async function addItem(spreadsheetId: string, item: Item): Promise<void> {
  await appendValues(spreadsheetId, `${ITEMS}!A:${LAST_COL}`, [itemToRow(item)]);
}

export async function updateItem(spreadsheetId: string, item: Item): Promise<void> {
  const row = await requireRow(spreadsheetId, item.id);
  await setValues(spreadsheetId, `${ITEMS}!A${row}:${LAST_COL}${row}`, [itemToRow(item)]);
}

export async function deleteItem(spreadsheetId: string, item: Item): Promise<void> {
  const row = await requireRow(spreadsheetId, item.id);
  await deleteRow(spreadsheetId, ITEMS, row);
  if (item.photoId) await deletePhoto(spreadsheetId, item.photoId).catch(() => {});
}
