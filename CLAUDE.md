# Spajza – project context for Claude

Grocery inventory web app (PWA). Users track what food they have at home, with a photo, expiry date and warnings.
Live: https://josipskrlec.github.io/Spajza/ · Repo: https://github.com/JosipSkrlec/Spajza (public, branch `main`).

## Working with the user

- The user (Josip) **chats in Croatian**, so reply in Croatian.
- **Everything written into the project is in English**: code comments, README, privacy page, Apps Script,
  sheet/column names. The **UI is bilingual (English + Croatian)**, switchable by the user: every UI string and
  user-facing error lives in `src/i18n.tsx` (`en` is the source, `hr` must have the same keys, enforced by the type).
  Never hard-code UI text in components; add a key to both dictionaries. Developer-only messages (missing env vars)
  stay English.
- The user is not a Google Cloud expert. Explain console steps click-by-click, and say *why* each step is needed.
- App name is **Spajza**, without "Š", everywhere (explicit user decision). Repo/package name: `spajza` / `Spajza`.

## Core decisions (do not reverse without asking)

1. **Web app, not an APK.** Users get a link; it can be added to the home screen. A Capacitor APK was considered and
   dropped (Android-only, needs native Google sign-in). It may come back later as a wrapper around the same code.
2. **No backend, no database, no paid hosting.** Static site on GitHub Pages. All data lives on the **Google Drive of
   whoever created the pantry**: folder `Spajza` → spreadsheet `Spajza`. The developer never sees user data.
3. **OAuth scope is `drive.file` only.** It is non-sensitive, so the app can be "In production" without Google
   verification. Strangers can use it with zero setup and see no "unverified app" warning. **Never switch to the full
   `drive` scope**: that is restricted and requires a paid yearly security assessment.
4. Because of `drive.file`, each user's copy of the app sees only files it created or that the user picked in
   **Google Picker**. Consequences:
   - Photos are stored **inside the spreadsheet** (sheet `Photos`, base64 split into 45,000-char cells B..U), not as
     Drive files. Otherwise partners could not see each other's photos.
   - An invited partner joins via invite link → sign in → **Picker** (preselected to the shared file) → select.
     The Picker needs an **API key** (`VITE_GOOGLE_API_KEY`), and the app ID = project number = Client ID prefix.
5. Each household is independent. Sharing = owner invites partner (Drive permission `writer` on spreadsheet + folder)
   and sends the invite link `?join=<spreadsheetId>`. The legacy `?inventar=` param still works.

## Data model (Google Sheet)

| Sheet | Content |
|---|---|
| `Items` | Row 1 headers: `ID, Name, Category, Quantity, Expiry, Photo, Added by, Added on, Note, Icon` (A..J). Category = built-in `fridge, freezer, pantry, other` or a custom key `c_<id>`; unknown keys (deleted custom category) are shown as `other`, rows are not rewritten. Quantity is text: a bare number = pieces (`2`), otherwise `<amount> <unit>` with unit ∈ `g, dag, kg, ml, l` (`500 g`, `1,5 l`); old free text still works. Expiry `YYYY-MM-DD` (parser also accepts `D.M.YYYY`). Photo = key in `Photos`. Icon = emoji shown when there is no photo (J was added later; `listItems` writes the J1 header into older sheets). |
| `Photos` | `A` = photo key (`p<id>`), `B..U` = base64 JPEG chunks. Photos are ~720 px, quality 0.62 (~50 KB). |
| `Settings` | Key/value: `folderId`, `warnDays` (default 3), `categories` (JSON `[{key,label,icon}]`, custom categories, shared by the household; re-read before every change). |

Barcode scanning (`src/barcode.ts`): browser `BarcodeDetector` only (Chrome on Android); the button is hidden where
it is missing (iPhone, most desktops). A library for iPhone was deferred (user decision 2026-12-12). Lookup:
Open Food Facts API v2, no key; only the barcode number is sent (stated in `privacy.html`). Barcodes never contain
the expiry date. Emoji suggestions by name: `src/emoji.ts` (Croatian + English stems).

All writes use `valueInputOption=RAW`. Rows are located by ID, re-reading column A before every update/delete,
because the partner may have changed rows.

## Auth / runtime behaviour

- Google Identity Services token model in the browser. The access token lasts **~1 h** with no refresh token. After
  expiry the app shows cached data (localStorage snapshot + Cache Storage for photos) and a "Sign in" button.
  `requireAuth()` triggers sign-in inside a click, because popups need a user gesture.
- 401 → `AuthError` (token expired). 403/404 → `AccessError` (no access → offer Picker). "API not enabled" errors
  are surfaced as-is.
- Service worker `public/sw.js`: cache-first only for hashed files in `/assets/`; everything else (HTML, icons,
  manifest) is network-first, so replaced icons show up without a cache bump. Bump `CACHE` when changing
  caching logic.

## Code map

`src/google.ts` auth + `gfetch` · `src/sheets.ts` Sheets API helpers · `src/inventory.ts` create/list/add/update/delete,
share, settings, `APP_NAME`, `CATEGORIES` · `src/photos.ts` compress, save/load photos (batched), cache ·
`src/picker.ts` Picker + `openSharedInventory` · `src/i18n.tsx` translations (`useT()` in components, `tr()`
elsewhere; default language **Croatian**; language saved in localStorage `spajza.lang`. **The language switch is
hidden for now** (`LANG_SWITCH_ENABLED = false`, user decision 2026-12-12: Croatian only, English kept for later).
Flip that flag to bring the switch back; keep both dictionaries up to date meanwhile) · `src/config.ts` env vars, invite link · `src/emoji.ts` emoji lists + name→emoji suggestion · `src/quantity.ts`
amount/unit parsing · `src/barcode.ts` scanner support + Open Food Facts lookup · `src/App.tsx` main screen ·
`src/components/` ItemForm, ItemCard, SettingsPanel, Screens (Login/Setup/Join/MissingConfig), Modal ·
`design/icon.svg` (app icon source: cardboard box labelled "Špajza", an explicit user choice; the Š appears only on
the icon. It is rendered with headless Chrome to `public/icon-192/512.png`, `icon-maskable-512.png` (full-bleed,
content scaled 0.8 into the safe zone) and `apple-touch-icon.png`. The text uses a system font (Segoe UI), so only
the PNGs are served, never the SVG. Re-render them if the SVG changes) ·
`public/privacy.html` (linked in Google Branding) · `apps-script/Reminder.gs` optional daily email (container-bound
Apps Script, reads `Items`/`Settings`) · `.github/workflows/deploy.yml` builds with repo **variables**
`VITE_GOOGLE_CLIENT_ID`, `VITE_GOOGLE_API_KEY` (optional `VITE_SPREADSHEET_ID`) and deploys to Pages.

## Commands

```
npm install
npm run dev          # http://localhost:5173
npm run dev:mobile   # https://<pc-ip-with-dashes>.nip.io:5174 (self-signed HTTPS, for phone testing on LAN)
npm run build        # tsc + vite build
```

Stack: React 19, Vite 8, TypeScript 7, `@vitejs/plugin-basic-ssl` (mobile dev only). No other runtime deps.

## Environment notes

- As of 2026-12-12, **Node and Git were not installed** on the user's PC (not on PATH). A portable Node was used from
  Claude's temp scratchpad, which can disappear. Suggest `winget install OpenJS.NodeJS.LTS` / `winget install Git.Git`
  if needed. The user pushes via GitHub Desktop or git.
- `.env.local` (git-ignored) holds the real Client ID + API key. `.env.example` must stay a blank template, because it
  is committed. Never commit the API key or print it in docs.
- The user's PC LAN IP was `192.168.8.137` (used for the nip.io origin). It may change.
- The old folder `C:\Users\Skrlex\Desktop\InventoryTracker` is obsolete (pre-move copy, Croatian text). Work only here.

## Google Cloud status (as of 2026-12-12)

Done by the user: project created, Client ID created (prefix `1026696539566`), API key created, site deployed and
reachable. **To verify / still to do** (see README "Creating the Google keys"):
- Picker API enabled; API key restricted to Websites (`https://josipskrlec.github.io/*`, localhost) + Picker API.
- Authorized JavaScript origin `https://josipskrlec.github.io` on the Client.
- Data Access: only `.../auth/drive.file`.
- Branding: privacy link `https://josipskrlec.github.io/Spajza/privacy.html` (was `privatnost.html` before the English rename).
- Audience: **Publish app** (In production).
- GitHub repo variables `VITE_GOOGLE_CLIENT_ID` and `VITE_GOOGLE_API_KEY` set, then re-run the deploy workflow.

## Gotchas

- GitHub Pages path is **case-sensitive**: `/Spajza/` (capital S).
- Vite `base: './'` (relative), so the build works under any sub-path.
- Any pantry created while the app used Croatian sheet names (`Namirnice`/`Slike`/`Postavke`) is incompatible. Create
  a new one.
- Google Sheets quota is ~300 requests/min per project. Fine for hundreds of users; a free increase is possible.
