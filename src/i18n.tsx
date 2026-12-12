import { useSyncExternalStore } from 'react';

/**
 * UI translations. English is the source; every other language must have exactly the same keys
 * (`Dict` is derived from `en`, so a missing or extra key is a type error).
 *
 * The language is chosen by the user (saved in localStorage); the default is Croatian.
 * Code outside React (error messages in google.ts etc.) uses `tr()`; components use `useT()`,
 * which also re-renders them when the language changes.
 */

export type Lang = 'en' | 'hr';

export const LANGS: { key: Lang; label: string }[] = [
  { key: 'en', label: 'English' },
  { key: 'hr', label: 'Hrvatski' },
];

/** "1 day" / "2 days". */
const enDays = (n: number) => `${n} ${Math.abs(n) === 1 ? 'day' : 'days'}`;
/** Croatian: 1, 21, 31 … dan; everything else dana (11 dana, 2 dana, 5 dana). */
const hrDays = (n: number) => `${n} ${Math.abs(n) % 10 === 1 && Math.abs(n) % 100 !== 11 ? 'dan' : 'dana'}`;

const en = {
  locale: 'en-GB',

  // Common
  signIn: 'Sign in',
  signOut: 'Sign out',
  signedInAs: (email: string) => `Signed in as ${email}`,
  save: 'Save',
  saving: 'Saving…',
  close: 'Close',
  loading: 'Loading…',
  cancel: 'Cancel',
  join: 'Join',
  joining: 'Joining…',
  or: 'or',
  language: 'Language',
  sessionExpired: 'Your session has expired.',

  categories: { fridge: 'Fridge', freezer: 'Freezer', pantry: 'Pantry', other: 'Other' },

  // Login / join / setup screens
  invitedTitle: 'You have been invited to a shared pantry.',
  invitedBody: 'Sign in with the Google account the invite was sent to.',
  tagline: 'Keep track of the groceries you have at home and when they expire. Your data stays on your own Google Drive.',
  signInWithGoogle: 'Sign in with Google',
  privacyLink: 'Privacy: your data stays on your Google Drive',
  joinTitle: 'Pantry invite',
  joinBody: (app: string) => (
    <>
      Click below. If a Google window opens, select <b>{app}</b> and click <b>Select</b>. You only need to do this once.
    </>
  ),
  stayOnMine: 'No, stay on my pantry',
  welcome: 'Welcome!',
  newPantry: 'New pantry',
  newPantryBody: (app: string) => (
    <>
      I will create a <b>{app}</b> folder on your Google Drive with a spreadsheet that stores everything, including
      photos.
    </>
  ),
  creating: 'Creating…',
  createMine: 'Create my pantry',
  joinSomeone: "Join someone's pantry",
  pasteInvite: 'Paste the invite link you received.',
  opening: 'Opening…',
  noLink: 'No link? Select it from Google Drive',
  badInviteLink: 'That does not look like an invite link. Paste the whole link you received.',

  // Main screen
  refresh: 'Refresh',
  settings: 'Settings',
  showingSaved: (when: string) => `Showing saved data${when ? ` (${when})` : ''}.`,
  selectAgain: 'Select again',
  accessLost: 'You do not have access to this pantry (the owner may have removed your access).',
  notLoaded: 'The pantry has not loaded yet.',
  confirmUsedUp: (name: string) => `Used up "${name}"? It will be removed from the list.`,
  nothingExpires: (days: number) => `Nothing expires in the next ${enDays(days)}`,
  expiredCount: 'Expired:',
  soonCount: 'Expiring soon:',
  search: '🔍 Search…',
  all: 'All',
  expiring: 'Expiring',
  emptyList: 'No groceries yet. Add the first one with the + button.',
  noMatch: 'Nothing matches this filter.',
  addItem: 'Add item',

  // Item card
  usedOne: 'Used one',
  usedUpRemove: 'Used up (remove from list)',

  // Item form
  quickDates: ['+3 days', '+1 wk', '+2 wks', '+1 mo', '+3 mo', '+6 mo', '+1 yr'],
  editItem: 'Edit item',
  newItem: 'New item',
  photoLoadFailed: 'Could not load the photo.',
  enterName: 'Enter a product name.',
  confirmRemove: (name: string) => `Remove "${name}" from the list?`,
  processingPhoto: 'Processing photo…',
  loadingPhoto: 'Loading photo…',
  noPhoto: 'No photo',
  takePhoto: '📷 Take photo',
  gallery: '🖼️ Gallery',
  removePhoto: 'Remove',
  nameLabel: 'Name *',
  namePlaceholder: 'e.g. Yogurt, Chicken, Rice',
  whereLabel: 'Where is it',
  expiryLabel: 'Expiry date',
  noExpiry: 'No expiry',
  quantityLabel: 'Quantity',
  quantityPlaceholder: 'e.g. 2',
  noteLabel: 'Note',
  notePlaceholder: "e.g. opened, for Friday's lunch",
  addedBy: (who: string, date: string) => `Added by ${who}${date ? ` on ${date}` : ''}`,
  removing: 'Removing…',
  usedUp: '🗑 Used up',
  uploadingPhoto: 'Uploading photo…',

  // Expiry labels
  noExpiryDate: 'No expiry date',
  expiredDaysAgo: (days: number) => `Expired ${enDays(days)} ago`,
  expiredYesterday: 'Expired yesterday',
  expiresToday: 'Expires today',
  expiresTomorrow: 'Expires tomorrow',
  daysLeft: (days: number) => `${enDays(days)} left`,

  // Settings
  warnRange: 'Enter a number of days between 0 and 60.',
  warnSaved: (days: number) => `Saved: you will be warned ${enDays(days)} before expiry.`,
  invalidEmail: 'Enter a valid email address (their Google account).',
  shared: (email: string) => `${email} now has access. Now send them the link below.`,
  shareText: (app: string) => `Join our ${app} pantry! Open the link and sign in with your Google account:`,
  linkCopied: 'Link copied. Paste it into a message.',
  copyFailed: 'Copy failed. Select the link and copy it manually.',
  signInToChange: 'Sign in to make changes.',
  inviteTitle: '🤝 Invite someone to your pantry',
  inviteStep1: '1. Their Gmail address',
  invite: 'Invite',
  inviteStep2: (who: string) => `2. Send them the link${who ? ` (${who})` : ''} – they open it on their phone and sign in`,
  send: 'Send',
  shareNote:
    'You will both see and add to the same list. Everything is saved in the spreadsheet on the Drive of whoever created the pantry.',
  warnTitle: '⚠️ Expiry warning',
  warnLabel: 'How many days before expiry to warn',
  dataTitle: '📁 Data',
  openSheet: '📊 Open the spreadsheet in Google Sheets',
  openFolder: '📁 Open the folder on Google Drive',
  confirmDisconnect: 'Disconnect this device from the pantry? Your data stays on Google Drive.',
  disconnect: 'Disconnect pantry',
  languageTitle: '🌐 Language',

  // Quantity units and emoji
  pcs: 'pcs',
  emojiButton: '😀 Emoji',
  noEmoji: 'No emoji',

  // Barcode
  scanBarcode: '🔎 Scan barcode',
  scanHint: 'Point the camera at the barcode.',
  cameraError: 'The camera could not be opened (no camera, or access was not allowed). Take a photo of the barcode instead.',
  startingCamera: 'Starting the camera…',
  scanFromPhoto: '📷 Take a photo of the barcode',
  readingBarcode: 'Reading the barcode…',
  barcodeNotInPhoto: 'No barcode found in the photo. Try again, closer and in focus.',
  loadingProductPhoto: 'Loading the product photo…',
  lookingUp: 'Looking up the product…',
  productFound: (name: string) => `Found: ${name}. Check the details and add the expiry date.`,
  productNotFound: (code: string) => `Product ${code} is not in the Open Food Facts database. Enter the name yourself.`,
  lookupFailed: 'Product lookup failed. Check your internet connection.',

  // Custom categories
  categoriesTitle: 'Categories',
  categoriesNote: 'The default categories are always there. Categories you add are shared with everyone in this pantry.',
  manageCategories: 'Add or delete categories',
  scrollCategories: 'Scroll categories',
  newCategoryLabel: 'New category',
  yourCategories: 'Your categories',
  newCategoryPlaceholder: 'e.g. Cellar',
  addCategory: 'Add',
  chooseIcon: 'Choose an icon',
  enterCategoryName: 'Enter a category name.',
  categoryAdded: (label: string) => `Category "${label}" added.`,
  categoryRemoved: (label: string) => `Category "${label}" deleted. Its items are now under "Other".`,
  confirmRemoveCategory: (label: string) => `Delete the category "${label}"? Its items will move to "Other".`,
  deleteCategory: 'Delete category',

  // Errors from the Google / data layer
  errCategoryExists: 'A category with that name already exists.',
  errGsiLoad: 'Google sign-in failed to load. Check your internet connection.',
  errSignInCancelled: 'Sign-in was cancelled.',
  errPopupBlocked: 'The browser blocked the sign-in window. Allow pop-ups for this site.',
  errSignInFailed: (type: string) => `Sign-in failed (${type || 'unknown error'}).`,
  errNeedsPermission: 'The app needs permission to work (the Google Drive checkbox on the sign-in screen).',
  errNotReady: 'Google sign-in is not ready yet. Try again in a moment.',
  errSessionExpired: 'Your session has expired. Please sign in again.',
  errApiDisabled: (msg: string) => `An API is not enabled in the Google Cloud Console: ${msg}`,
  errNoAccess: 'You do not have access to this file.',
  errHttp: (status: number) => `Error ${status}`,
  errItemGone: 'This item no longer exists (someone may have removed it). Refresh the list.',
  errPhotoRead: 'Could not read the photo.',
  errPhotoTooLarge: 'The photo is too large.',
  errPhotoProcess: 'Could not process the photo.',
  errMissingSheet: (title: string) => `The spreadsheet is missing the "${title}" sheet.`,
  errPickerLoad: "Google's file picker failed to load. Check your internet connection.",
  pickerTitle: (app: string) => `Select "${app}" and click Select`,
  errNothingPicked: (email: string) =>
    'No pantry selected. If you did not see it in the dialog, the owner has not shared it with your account' +
    (email ? ` (${email})` : '') +
    ' yet. Ask them to invite you in the app: ⚙️ → Invite.',
  errNotAPantry: (app: string) => `The selected spreadsheet is not a ${app} pantry, or you do not have edit access.`,
};

export type Dict = typeof en;

const hr: Dict = {
  locale: 'hr-HR',

  signIn: 'Prijavi se',
  signOut: 'Odjavi se',
  signedInAs: (email: string) => `Prijavljeni račun: ${email}`,
  save: 'Spremi',
  saving: 'Spremam…',
  close: 'Zatvori',
  loading: 'Učitavam…',
  cancel: 'Odustani',
  join: 'Pridruži se',
  joining: 'Pridružujem…',
  or: 'ili',
  language: 'Jezik',
  sessionExpired: 'Sesija je istekla.',

  categories: { fridge: 'Hladnjak', freezer: 'Zamrzivač', pantry: 'Smočnica', other: 'Ostalo' },

  invitedTitle: 'Stigla ti je pozivnica u zajedničku špajzu.',
  invitedBody: 'Prijavi se Google računom na koji je poslana pozivnica.',
  tagline: 'Prati koje namirnice imaš doma i kada im istječe rok. Podaci ostaju na tvom Google Driveu.',
  signInWithGoogle: 'Prijava putem Googlea',
  privacyLink: 'Privatnost: podaci ostaju na tvom Google Driveu',
  joinTitle: 'Pozivnica u špajzu',
  joinBody: (app: string) => (
    <>
      Klikni ispod. Ako se otvori Googleov prozor, označi <b>{app}</b> i klikni <b>Odaberi</b>. To trebaš napraviti
      samo jednom.
    </>
  ),
  stayOnMine: 'Ne, ostani na mojoj špajzi',
  welcome: 'Dobro došli!',
  newPantry: 'Nova špajza',
  newPantryBody: (app: string) => (
    <>
      Na tvom Google Driveu napravit ću mapu <b>{app}</b> s tablicom u koju se sprema sve, pa i fotografije.
    </>
  ),
  creating: 'Izrađujem…',
  createMine: 'Napravi moju špajzu',
  joinSomeone: 'Pridruži se nečijoj špajzi',
  pasteInvite: 'Zalijepi poveznicu iz pozivnice.',
  opening: 'Otvaram…',
  noLink: 'Nemaš poveznicu? Odaberi tablicu s Google Drivea',
  badInviteLink: 'To ne izgleda kao poveznica iz pozivnice. Zalijepi cijelu poveznicu.',

  refresh: 'Osvježi',
  settings: 'Postavke',
  showingSaved: (when: string) => `Prikazani su spremljeni podaci${when ? ` (${when})` : ''}.`,
  selectAgain: 'Odaberi ponovno',
  accessLost: 'Nemaš pristup ovoj špajzi (vlasnik ti je možda uklonio pristup).',
  notLoaded: 'Špajza se još nije učitala.',
  confirmUsedUp: (name: string) => `Označiti „${name}” kao potrošeno? Maknut će se s popisa.`,
  nothingExpires: (days: number) => `Ništa ne istječe u roku od ${days} dana`,
  expiredCount: 'Isteklo:',
  soonCount: 'Uskoro istječe:',
  search: '🔍 Pretraži…',
  all: 'Sve',
  expiring: 'Istječe',
  emptyList: 'Još nema namirnica. Dodaj prvu tipkom +.',
  noMatch: 'Ništa ne odgovara ovom filtru.',
  addItem: 'Dodaj namirnicu',

  usedOne: 'Jedan manje',
  usedUpRemove: 'Potrošeno (makni s popisa)',

  quickDates: ['+3 dana', '+1 tj.', '+2 tj.', '+1 mj.', '+3 mj.', '+6 mj.', '+1 god.'],
  editItem: 'Uredi namirnicu',
  newItem: 'Nova namirnica',
  photoLoadFailed: 'Fotografija se nije mogla učitati.',
  enterName: 'Upiši naziv namirnice.',
  confirmRemove: (name: string) => `Maknuti „${name}” s popisa?`,
  processingPhoto: 'Obrađujem fotografiju…',
  loadingPhoto: 'Učitavam fotografiju…',
  noPhoto: 'Nema fotografije',
  takePhoto: '📷 Fotografiraj',
  gallery: '🖼️ Galerija',
  removePhoto: 'Ukloni',
  nameLabel: 'Naziv *',
  namePlaceholder: 'npr. jogurt, piletina, riža',
  whereLabel: 'Gdje se nalazi',
  expiryLabel: 'Rok trajanja',
  noExpiry: 'Bez roka',
  quantityLabel: 'Količina',
  quantityPlaceholder: 'npr. 2',
  noteLabel: 'Bilješka',
  notePlaceholder: 'npr. otvoreno, za ručak u petak',
  addedBy: (who: string, date: string) => `Dodao/la: ${who}${date ? `, ${date}` : ''}`,
  removing: 'Uklanjam…',
  usedUp: '🗑 Potrošeno',
  uploadingPhoto: 'Šaljem fotografiju…',

  noExpiryDate: 'Bez roka trajanja',
  expiredDaysAgo: (days: number) => `Isteklo prije ${days} dana`,
  expiredYesterday: 'Isteklo jučer',
  expiresToday: 'Istječe danas',
  expiresTomorrow: 'Istječe sutra',
  daysLeft: (days: number) => `Još ${hrDays(days)}`,

  warnRange: 'Upiši broj dana od 0 do 60.',
  warnSaved: (days: number) => `Spremljeno: upozorenje stiže ${days} dana prije isteka roka.`,
  invalidEmail: 'Upiši ispravnu e-mail adresu (Google račun te osobe).',
  shared: (email: string) => `${email} sada ima pristup. Još pošalji poveznicu ispod.`,
  shareText: (app: string) =>
    `Pridruži se našoj špajzi u aplikaciji ${app}! Otvori poveznicu i prijavi se svojim Google računom:`,
  linkCopied: 'Poveznica je kopirana. Zalijepi je u poruku.',
  copyFailed: 'Kopiranje nije uspjelo. Označi poveznicu i kopiraj je ručno.',
  signInToChange: 'Za promjene se prijavi.',
  inviteTitle: '🤝 Pozovi nekoga u svoju špajzu',
  inviteStep1: '1. Gmail adresa te osobe',
  invite: 'Pozovi',
  inviteStep2: (who: string) =>
    `2. Pošalji poveznicu${who ? ` (${who})` : ''} – osoba je otvori na mobitelu i prijavi se`,
  send: 'Pošalji',
  shareNote:
    'Oboje ćete vidjeti i dopunjavati isti popis. Sve se sprema u tablicu na Google Driveu osobe koja je napravila špajzu.',
  warnTitle: '⚠️ Upozorenje o roku',
  warnLabel: 'Koliko dana prije isteka roka upozoriti',
  dataTitle: '📁 Podaci',
  openSheet: '📊 Otvori tablicu u Google tablicama',
  openFolder: '📁 Otvori mapu na Google Driveu',
  confirmDisconnect: 'Odspojiti ovaj uređaj od špajze? Podaci ostaju na Google Driveu.',
  disconnect: 'Odspoji špajzu',
  languageTitle: '🌐 Jezik',

  pcs: 'kom',
  emojiButton: '😀 Emoji',
  noEmoji: 'Bez emojija',

  scanBarcode: '🔎 Skeniraj barkod',
  scanHint: 'Usmjeri kameru prema barkodu.',
  cameraError: 'Kamera se nije mogla otvoriti (nema kamere ili pristup nije dopušten). Umjesto toga fotografiraj barkod.',
  startingCamera: 'Pokrećem kameru…',
  scanFromPhoto: '📷 Fotografiraj barkod',
  readingBarcode: 'Čitam barkod…',
  barcodeNotInPhoto: 'Na fotografiji nije pronađen barkod. Pokušaj ponovno, bliže i oštrije.',
  loadingProductPhoto: 'Učitavam fotografiju proizvoda…',
  lookingUp: 'Tražim proizvod…',
  productFound: (name: string) => `Pronađeno: ${name}. Provjeri podatke i dodaj rok trajanja.`,
  productNotFound: (code: string) => `Proizvod ${code} nije u bazi Open Food Facts. Upiši naziv ručno.`,
  lookupFailed: 'Traženje proizvoda nije uspjelo. Provjeri internetsku vezu.',

  categoriesTitle: 'Kategorije',
  categoriesNote: 'Zadane kategorije uvijek postoje. Kategorije koje dodaš vide svi u ovoj špajzi.',
  manageCategories: 'Dodaj ili obriši kategorije',
  scrollCategories: 'Pomicanje kategorija',
  newCategoryLabel: 'Nova kategorija',
  yourCategories: 'Tvoje kategorije',
  newCategoryPlaceholder: 'npr. Podrum',
  addCategory: 'Dodaj',
  chooseIcon: 'Odaberi ikonu',
  enterCategoryName: 'Upiši naziv kategorije.',
  categoryAdded: (label: string) => `Kategorija „${label}” je dodana.`,
  categoryRemoved: (label: string) => `Kategorija „${label}” je obrisana. Njezine namirnice sad su pod „Ostalo”.`,
  confirmRemoveCategory: (label: string) => `Obrisati kategoriju „${label}”? Njezine namirnice prelaze u „Ostalo”.`,
  deleteCategory: 'Obriši kategoriju',

  errCategoryExists: 'Kategorija s tim nazivom već postoji.',
  errGsiLoad: 'Google prijava se nije učitala. Provjeri internetsku vezu.',
  errSignInCancelled: 'Prijava je otkazana.',
  errPopupBlocked: 'Preglednik je blokirao prozor za prijavu. Dopusti skočne prozore za ovu stranicu.',
  errSignInFailed: (type: string) => `Prijava nije uspjela (${type || 'nepoznata greška'}).`,
  errNeedsPermission: 'Aplikaciji treba dopuštenje za rad (kvačica za Google Drive na ekranu prijave).',
  errNotReady: 'Google prijava još nije spremna. Pokušaj ponovno za trenutak.',
  errSessionExpired: 'Sesija je istekla. Prijavi se ponovno.',
  errApiDisabled: (msg: string) => `Neki API nije uključen u Google Cloud Consoleu: ${msg}`,
  errNoAccess: 'Nemaš pristup ovoj datoteci.',
  errHttp: (status: number) => `Greška ${status}`,
  errItemGone: 'Ova namirnica više ne postoji (netko ju je možda maknuo). Osvježi popis.',
  errPhotoRead: 'Fotografija se nije mogla pročitati.',
  errPhotoTooLarge: 'Fotografija je prevelika.',
  errPhotoProcess: 'Fotografija se nije mogla obraditi.',
  errMissingSheet: (title: string) => `U tablici nedostaje list „${title}”.`,
  errPickerLoad: 'Googleov izbornik datoteka nije se učitao. Provjeri internetsku vezu.',
  pickerTitle: (app: string) => `Označi „${app}” i klikni Odaberi`,
  errNothingPicked: (email: string) =>
    'Nije odabrana nijedna špajza. Ako je nisi vidio/la u prozoru, vlasnik je još nije podijelio s tvojim računom' +
    (email ? ` (${email})` : '') +
    '. Zamoli vlasnika da te pozove u aplikaciji: ⚙️ → Pozovi.',
  errNotAPantry: (app: string) => `Odabrana tablica nije špajza iz aplikacije ${app} ili nemaš pravo uređivanja.`,
};

const DICTS: Record<Lang, Dict> = { en, hr };
const STORAGE_KEY = 'spajza.lang';

/** Language used when the user has not picked one. */
const DEFAULT_LANG: Lang = 'hr';

/**
 * The language switch is hidden for now (user decision, 2026-12-12): the app is Croatian only.
 * Set to true to show the English/Croatian buttons again (login/setup/join screens and Settings).
 */
export const LANG_SWITCH_ENABLED = false;

function initialLang(): Lang {
  if (!LANG_SWITCH_ENABLED) return DEFAULT_LANG;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'hr') return saved;
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_LANG;
}

let lang: Lang = initialLang();
document.documentElement.lang = lang;
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return lang;
}

export function setLang(next: Lang) {
  if (next === lang) return;
  lang = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* not critical */
  }
  document.documentElement.lang = next;
  listeners.forEach((l) => l());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Current translations, for code outside React components. */
export function tr(): Dict {
  return DICTS[lang];
}

/** Current translations inside a component; re-renders it when the language changes. */
export function useT(): Dict {
  return DICTS[useSyncExternalStore(subscribe, getLang)];
}
