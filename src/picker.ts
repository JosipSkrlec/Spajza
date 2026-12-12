import { API_KEY, APP_ID } from './config';
import { AccessError, accessToken, AuthError } from './google';
import { APP_NAME, loadSettings } from './inventory';

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Google Picker = Googleov prozor za odabir datoteke. Kad partner u njemu odabere zajedničku
 * tablicu, Google aplikaciji (uz "drive.file" pristup) dopusti rad s tom tablicom za njegov račun.
 */
let loading: Promise<void> | null = null;

function loadPicker(): Promise<void> {
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const fail = () => {
        loading = null;
        reject(new Error('Googleov prozor za odabir se nije učitao. Provjeri internetsku vezu.'));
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

/** Otvori Picker; ako je `fileId` zadan, prikaže samo tu tablicu. Vraća ID odabrane tablice ili null (odustao). */
export async function pickSpreadsheet(fileId?: string): Promise<string | null> {
  if (!API_KEY) throw new Error('Nedostaje VITE_GOOGLE_API_KEY (API ključ za Google Picker, vidi README).');
  await loadPicker();
  const token = accessToken();
  if (!token) throw new AuthError('Prijava je istekla. Prijavi se ponovno.');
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
      .setLocale('hr')
      .setTitle(`Odaberi "${APP_NAME}" i klikni Select`)
      .setCallback((data: any) => {
        if (data.action === g.picker.Action.PICKED) resolve(data.docs?.[0]?.id ?? null);
        else if (data.action === g.picker.Action.CANCEL) resolve(null);
      })
      .build();
    picker.setVisible(true);
  });
}

/**
 * Spoji se na inventar koji je netko podijelio. Ako app još nema pristup tablici,
 * otvori Picker da je korisnik odabere (jedan klik). Vraća ID tablice.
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
      'Spajza nije odabrana. Ako je u prozoru nisi vidio/la, vlasnik je još nije podijelio s tvojim računom' +
        (email ? ` (${email})` : '') +
        '. Zamoli ga da te pozove u aplikaciji: ⚙️ → Pozovi.',
    );
  }
  try {
    await loadSettings(picked);
  } catch (e) {
    if (e instanceof AccessError) {
      throw new Error('Odabrana tablica nije Spajza ili nemaš pravo uređivanja.');
    }
    throw e;
  }
  return picked;
}
