import { API_KEY, APP_ID } from './config';
import { AccessError, accessToken, AuthError } from './google';
import { APP_NAME, loadSettings } from './inventory';

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Google Picker = Google's file selection dialog. When the partner selects the shared spreadsheet
 * in it, Google lets the app (with "drive.file" access) work with that spreadsheet on their account.
 */
let loading: Promise<void> | null = null;

function loadPicker(): Promise<void> {
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const fail = () => {
        loading = null;
        reject(new Error("Google's file picker failed to load. Check your internet connection."));
      };
      const init = () => (window as any).gapi.load('picker', { callback: () => resolve(), onerror: fail });
      if ((window as any).gapi?.load) return init();
      const s = document.createElement('script');
      s.src = 'https://apis.google.com/js/api.js';
      s.async = true;
      s.onload = init;
      s.onerror = fail;
      document.head.appendChild(s);
    });
  }
  return loading;
}

/** Opens the Picker; if `fileId` is given, only that spreadsheet is shown. Returns the selected ID, or null if cancelled. */
export async function pickSpreadsheet(fileId?: string): Promise<string | null> {
  if (!API_KEY) throw new Error('VITE_GOOGLE_API_KEY is missing (API key for Google Picker, see README).');
  await loadPicker();
  const token = accessToken();
  if (!token) throw new AuthError('Your session has expired. Please sign in again.');
  const g = (window as any).google;

  return new Promise((resolve) => {
    const view = new g.picker.DocsView(g.picker.ViewId.SPREADSHEETS).setMode(g.picker.DocsViewMode.LIST);
    if (fileId) view.setFileIds(fileId);
    else view.setQuery(APP_NAME);

    const picker = new g.picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(token)
      .setDeveloperKey(API_KEY)
      .setAppId(APP_ID)
      .setLocale('en')
      .setTitle(`Select "${APP_NAME}" and click Select`)
      .setCallback((data: any) => {
        if (data.action === g.picker.Action.PICKED) resolve(data.docs?.[0]?.id ?? null);
        else if (data.action === g.picker.Action.CANCEL) resolve(null);
      })
      .build();
    picker.setVisible(true);
  });
}

/**
 * Joins a pantry someone shared. If the app does not have access to the spreadsheet yet,
 * it opens the Picker so the user can select it (one click). Returns the spreadsheet ID.
 */
export async function openSharedInventory(spreadsheetId?: string, email?: string): Promise<string> {
  if (spreadsheetId) {
    try {
      await loadSettings(spreadsheetId);
      return spreadsheetId;
    } catch (e) {
      if (!(e instanceof AccessError)) throw e;
    }
  }
  const picked = await pickSpreadsheet(spreadsheetId);
  if (!picked) {
    throw new Error(
      `No pantry selected. If you did not see it in the dialog, the owner has not shared it with your account` +
        (email ? ` (${email})` : '') +
        ' yet. Ask them to invite you in the app: ⚙️ → Invite.',
    );
  }
  try {
    await loadSettings(picked);
  } catch (e) {
    if (e instanceof AccessError) {
      throw new Error(`The selected spreadsheet is not a ${APP_NAME} pantry, or you do not have edit access.`);
    }
    throw e;
  }
  return picked;
}
