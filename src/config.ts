export const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
/** API key for Google Picker (the dialog in which an invited person selects the shared pantry). */
export const API_KEY = import.meta.env.VITE_GOOGLE_API_KEY?.trim() || '';
/** Google Cloud project number = first part of the Client ID. Picker needs it to grant the app access to the selected file. */
export const APP_ID = CLIENT_ID.split('-')[0];

const ENV_SHEET = import.meta.env.VITE_SPREADSHEET_ID?.trim() || '';
const SHEET_KEY = 'inv.spreadsheetId';
const INVITE_KEY = 'inv.invite';
const INVITE_PARAM = 'join';
const LEGACY_INVITE_PARAM = 'inventar';
const ID_RE = /^[a-zA-Z0-9_-]{20,}$/;

export function getSpreadsheetId(): string | null {
  return ENV_SHEET || localStorage.getItem(SHEET_KEY);
}

export function setSpreadsheetId(id: string | null) {
  if (id) localStorage.setItem(SHEET_KEY, id);
  else localStorage.removeItem(SHEET_KEY);
}

/** Extracts the spreadsheet ID from an invite link, a full Google Sheets link, or returns a bare ID. */
export function extractSpreadsheetId(input: string): string | null {
  const s = input.trim();
  const fromParam = s.match(/[?&](?:join|inventar)=([a-zA-Z0-9_-]{20,})/);
  if (fromParam) return fromParam[1];
  const fromUrl = s.match(/\/d\/([a-zA-Z0-9_-]{20,})/);
  if (fromUrl) return fromUrl[1];
  if (ID_RE.test(s)) return s;
  return null;
}

/** Invite link: when the partner opens it and signs in, the app walks them through joining the same pantry. */
export function inviteLink(spreadsheetId: string): string {
  return `${location.origin}${location.pathname}?${INVITE_PARAM}=${spreadsheetId}`;
}

export function getPendingInvite(): string | null {
  return localStorage.getItem(INVITE_KEY);
}

export function clearPendingInvite() {
  localStorage.removeItem(INVITE_KEY);
}

/** If the page was opened via an invite (?join=ID), remember the invite and clean up the URL. */
export function consumeInviteParam() {
  const params = new URLSearchParams(location.search);
  const id = params.get(INVITE_PARAM) ?? params.get(LEGACY_INVITE_PARAM);
  if (id && ID_RE.test(id)) {
    localStorage.setItem(INVITE_KEY, id);
    params.delete(INVITE_PARAM);
    params.delete(LEGACY_INVITE_PARAM);
    const rest = params.toString();
    history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
  }
}
