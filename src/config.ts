export const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
/** API ključ za Google Picker (prozor u kojem partner odabere zajednički inventar). */
export const API_KEY = import.meta.env.VITE_GOOGLE_API_KEY?.trim() || '';
/** Broj Google Cloud projekta = prvi dio Client ID-a. Picker ga treba da bi app dobio pristup odabranoj datoteci. */
export const APP_ID = CLIENT_ID.split('-')[0];

const ENV_SHEET = import.meta.env.VITE_SPREADSHEET_ID?.trim() || '';
const SHEET_KEY = 'inv.spreadsheetId';
const INVITE_KEY = 'inv.invite';
const ID_RE = /^[a-zA-Z0-9_-]{20,}$/;

export function getSpreadsheetId(): string | null {
  return ENV_SHEET || localStorage.getItem(SHEET_KEY);
}

export function setSpreadsheetId(id: string | null) {
  if (id) localStorage.setItem(SHEET_KEY, id);
  else localStorage.removeItem(SHEET_KEY);
}

/** Izvuče ID tablice iz linka pozivnice, punog Google Sheets linka ili vrati sam ID. */
export function extractSpreadsheetId(input: string): string | null {
  const s = input.trim();
  const fromParam = s.match(/[?&]inventar=([a-zA-Z0-9_-]{20,})/);
  if (fromParam) return fromParam[1];
  const fromUrl = s.match(/\/d\/([a-zA-Z0-9_-]{20,})/);
  if (fromUrl) return fromUrl[1];
  if (ID_RE.test(s)) return s;
  return null;
}

/** Link za pozivnicu: kad ga partner otvori i prijavi se, app ga provede kroz spajanje na isti inventar. */
export function inviteLink(spreadsheetId: string): string {
  return `${location.origin}${location.pathname}?inventar=${spreadsheetId}`;
}

export function getPendingInvite(): string | null {
  return localStorage.getItem(INVITE_KEY);
}

export function clearPendingInvite() {
  localStorage.removeItem(INVITE_KEY);
}

/** Ako je stranica otvorena preko pozivnice (?inventar=ID), zapamti pozivnicu i očisti URL. */
export function consumeInviteParam() {
  const params = new URLSearchParams(location.search);
  const id = params.get('inventar');
  if (id && ID_RE.test(id)) {
    localStorage.setItem(INVITE_KEY, id);
    params.delete('inventar');
    const rest = params.toString();
    history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
  }
}
