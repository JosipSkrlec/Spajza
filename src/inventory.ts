import { gjson } from './google';
import { normalizeDate } from './dates';
import { tr } from './i18n';
import { SHEETS_API, appendValues, batchUpdate, deleteRow, findRow, getValues, setValues } from './sheets';
import { PHOTOS_SHEET, deletePhoto } from './photos';

/**
 * The "database" is a single Google Sheet in a "Spajza" folder on the Drive of the user who created it:
 *  - sheet "Items":    one row = one product
 *  - sheet "Photos":   downscaled photos (JPEG as base64 text, split across several cells)
 *  - sheet "Settings": key / value
 * Everything lives in ONE file, so sharing that one spreadsheet is all a partner needs.
 */

/** App name as shown to users (UI, page title, home-screen name, share text, emails). */
export const APP_NAME = 'Špajza';

/**
 * Name of the folder and spreadsheet created on Drive. Deliberately without "Š": existing pantries already use it,
 * and the Picker searches Drive by this name, so changing it would hide older pantries from "select from Drive".
 */
export const DRIVE_NAME = 'Spajza';

/** A built-in key (fridge, freezer, pantry, other) or a custom category key (`c_<id>`). */
export type Category = string;

/**
 * Built-in categories have no `label` (it is translated: `categories` in i18n.tsx).
 * Custom categories are added by the users, stored in Settings → `categories` (JSON), and have a `label`.
 */
export interface CategoryDef {
  key: Category;
  icon: string;
  label?: string;
}

export const CATEGORIES: CategoryDef[] = [
  { key: 'fridge', icon: '🧊' },
  { key: 'freezer', icon: '❄️' },
  { key: 'pantry', icon: '🥫' },
  { key: 'other', icon: '📦' },
];
const OTHER = CATEGORIES[3];

/** Built-in categories, then the custom ones, with "other" last. */
export function allCategories(custom: CategoryDef[] = []): CategoryDef[] {
  return [...CATEGORIES.slice(0, 3), ...custom, OTHER];
}

/** The category for a key; unknown keys (e.g. a deleted custom category) count as "other". */
export function categoryInfo(key: string, custom: CategoryDef[] = []): CategoryDef {
  return CATEGORIES.find((c) => c.key === key) ?? custom.find((c) => c.key === key) ?? OTHER;
}

export function categoryLabel(c: CategoryDef): string {
  return c.label ?? (tr().categories as Record<string, string>)[c.key] ?? c.key;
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
  icon: string; // emoji shown when there is no photo, or ''
}

export interface Settings {
  rootFolderId: string;
  warnDays: number;
  categories: CategoryDef[];
}

const ITEMS = 'Items';
const SETTINGS = 'Settings';
const CATEGORIES_KEY = 'categories';
const HEADERS = ['ID', 'Name', 'Category', 'Quantity', 'Expiry', 'Photo', 'Added by', 'Added on', 'Note', 'Icon'];
const LAST_COL = 'J';
const ICON_COL = 9; // index of "Icon" (column J), added after the first release

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

function itemToRow(i: Item): string[] {
  return [i.id, i.name, i.category, i.quantity, i.expiry, i.photoId, i.addedBy, i.addedAt, i.note, i.icon];
}

function rowToItem(r: unknown[]): Item {
  const s = (k: number) => (r[k] === undefined || r[k] === null ? '' : String(r[k]));
  return {
    id: s(0),
    name: s(1),
    // Kept as stored, even if unknown: categoryInfo() shows unknown keys as "other".
    category: s(2).trim().toLowerCase() || 'other',
    quantity: s(3),
    expiry: normalizeDate(s(4)),
    photoId: s(5),
    addedBy: s(6),
    addedAt: s(7),
    note: s(8),
    icon: s(ICON_COL).trim(),
  };
}

function parseCategories(raw: string | undefined): CategoryDef[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list
      .filter((c) => c && typeof c.key === 'string' && typeof c.label === 'string' && c.key && c.label)
      .map((c) => ({ key: String(c.key), label: String(c.label), icon: typeof c.icon === 'string' ? c.icon : '🏷️' }));
  } catch {
    return [];
  }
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
  const rootFolderId = await createDriveFile({ name: DRIVE_NAME, mimeType: FOLDER_MIME });
  const spreadsheetId = await createDriveFile({
    name: DRIVE_NAME,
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
    categories: parseCategories(map.get(CATEGORIES_KEY)),
  };
}

/**
 * Adds a custom category. Re-reads the list first, because the partner may have changed it.
 * Returns the new list.
 */
export async function addCategory(spreadsheetId: string, label: string, icon: string): Promise<CategoryDef[]> {
  const { categories } = await loadSettings(spreadsheetId);
  const folded = label.trim().toLowerCase();
  const taken = allCategories(categories).some((c) => categoryLabel(c).toLowerCase() === folded);
  if (taken) throw new Error(tr().errCategoryExists);
  const next = [...categories, { key: `c_${newId()}`, label: label.trim(), icon }];
  await saveSetting(spreadsheetId, CATEGORIES_KEY, JSON.stringify(next));
  return next;
}

/** Removes a custom category. Its items keep the key and are shown under "other". Returns the new list. */
export async function removeCategory(spreadsheetId: string, key: string): Promise<CategoryDef[]> {
  const { categories } = await loadSettings(spreadsheetId);
  const next = categories.filter((c) => c.key !== key);
  await saveSetting(spreadsheetId, CATEGORIES_KEY, JSON.stringify(next));
  return next;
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
  const rows = await getValues(spreadsheetId, `${ITEMS}!A1:${LAST_COL}`);
  // Pantries created before the "Icon" column existed: add its header once (the data itself just works).
  if (rows.length && String(rows[0][ICON_COL] ?? '') !== HEADERS[ICON_COL]) {
    void setValues(spreadsheetId, `${ITEMS}!${LAST_COL}1`, [[HEADERS[ICON_COL]]]).catch(() => {});
  }
  return rows
    .slice(1)
    .filter((r) => r[0] && r[1])
    .map(rowToItem);
}

async function requireRow(spreadsheetId: string, id: string): Promise<number> {
  const row = await findRow(spreadsheetId, ITEMS, id);
  if (!row || row < 2) throw new Error(tr().errItemGone);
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
