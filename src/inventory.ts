import { gjson } from './google';
import { normalizeDate } from './dates';
import { SHEETS_API, appendValues, batchUpdate, deleteRow, findRow, getValues, setValues } from './sheets';
import { PHOTOS_SHEET, deletePhoto } from './photos';

/**
 * "Baza" je jedna Google tablica u folderu "Spajza" na Driveu korisnika koji ju je napravio:
 *  - list "Namirnice": jedan red = jedan proizvod
 *  - list "Slike":     smanjene slike (JPEG kao base64 tekst, razlomljen u više ćelija)
 *  - list "Postavke":  ključ / vrijednost
 * Sve je u JEDNOJ datoteci, pa je partneru dovoljno podijeliti tu jednu tablicu.
 */

/** Ime aplikacije, ujedno ime foldera i tablice na Driveu. */
export const APP_NAME = 'Spajza';

export type Category = 'hladnjak' | 'zamrzivac' | 'smocnica' | 'ostalo';

export const CATEGORIES: { key: Category; label: string; icon: string }[] = [
  { key: 'hladnjak', label: 'Hladnjak', icon: '🧊' },
  { key: 'zamrzivac', label: 'Zamrzivač', icon: '❄️' },
  { key: 'smocnica', label: 'Smočnica', icon: '🥫' },
  { key: 'ostalo', label: 'Ostalo', icon: '📦' },
];

export function categoryInfo(key: string) {
  return CATEGORIES.find((c) => c.key === key) ?? CATEGORIES[3];
}

export interface Item {
  id: string;
  name: string;
  category: Category;
  quantity: string;
  expiry: string; // YYYY-MM-DD ili ''
  photoId: string; // ključ slike u listu "Slike" ili ''
  addedBy: string;
  addedAt: string;
  note: string;
}

export interface Settings {
  rootFolderId: string;
  warnDays: number;
}

const ITEMS = 'Namirnice';
const SETTINGS = 'Postavke';
const HEADERS = ['ID', 'Naziv', 'Kategorija', 'Količina', 'Rok', 'Slika', 'Dodao/la', 'Dodano', 'Bilješka'];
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
    category: (CATEGORIES.some((c) => c.key === cat) ? cat : 'ostalo') as Category,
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

/* ---------- Kreiranje i postavke ---------- */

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
            ['mapaId', rootFolderId],
            ['upozorenjeDana', '3'],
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
  const warn = parseInt(map.get('upozorenjeDana') ?? '', 10);
  return {
    rootFolderId: map.get('mapaId') ?? '',
    warnDays: Number.isFinite(warn) && warn >= 0 ? warn : 3,
  };
}

export async function saveSetting(spreadsheetId: string, key: string, value: string): Promise<void> {
  const row = await findRow(spreadsheetId, SETTINGS, key);
  if (row) await setValues(spreadsheetId, `${SETTINGS}!B${row}`, [[value]]);
  else await appendValues(spreadsheetId, `${SETTINGS}!A:B`, [[key, value]]);
}

/**
 * Podijeli tablicu s partnerom kao urednikom (Google mu pošalje mail).
 * Folder se dijeli "usput" da ga partner vidi na Driveu; ako to ne uspije (npr. dijeli netko tko nije vlasnik), nije bitno.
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
      /* nije bitno */
    }
  }
}

/* ---------- Namirnice ---------- */

export async function listItems(spreadsheetId: string): Promise<Item[]> {
  const rows = await getValues(spreadsheetId, `${ITEMS}!A2:${LAST_COL}`);
  return rows.filter((r) => r[0] && r[1]).map(rowToItem);
}

async function requireRow(spreadsheetId: string, id: string): Promise<number> {
  const row = await findRow(spreadsheetId, ITEMS, id);
  if (!row || row < 2) throw new Error('Proizvod više ne postoji (možda ga je netko već obrisao). Osvježi popis.');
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
