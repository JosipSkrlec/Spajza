# <img src="public/icon-192.png" alt="" width="40" height="40" align="top" /> Spajza

A web app for tracking the groceries you have at home: photo, expiry date, and a warning when something is about to
expire. It works on phones and desktops, and on a phone it can be added to the home screen like a regular app.

**Live:** <https://josipskrlec.github.io/Spajza/>

- **No server, no database.** Every user gets their own pantry: a spreadsheet on **their own** Google Drive (photos included).
- **Sharing:** the owner invites someone (e.g. a partner) and both of them write to the same spreadsheet.
- **The app author cannot see anyone's data.**

```
User A (creates the pantry)                User B (receives the invite link)
   │ Sign in → Allow                          │ Open link → Sign in → Allow → select "Spajza"
   ▼                                          ▼
   User A's Google Drive:  📁 Spajza / 📊 Spajza (spreadsheet)
                              ├─ sheet Items
                              ├─ sheet Photos
                              └─ sheet Settings
```

---

## Contents

1. [Why the developer needs a Google Cloud project](#why-the-developer-needs-a-google-cloud-project)
2. [Creating the Google keys (Client ID + API key)](#creating-the-google-keys-client-id--api-key)
3. [Deploying to GitHub Pages](#deploying-to-github-pages)
4. [Running locally](#running-locally)
5. [What it looks like for users](#what-it-looks-like-for-users)
6. [Daily email reminder (optional)](#daily-email-reminder-optional)
7. [Limitations](#limitations)
8. [Code structure](#code-structure)

---

## Why the developer needs a Google Cloud project

Before any website may ask a user "can I access your Google Drive?", Google has to know **which app is asking**.
So you (the developer) register Spajza with Google **once**, and get two values:

| Value | What it is for | Secret? |
|---|---|---|
| **Client ID** | The app's "ID card". It is why users see "Spajza wants to access…" on the Google sign-in screen | No. It is the same for every user and visible in the page source |
| **API key** | Needed by Google Picker, the file dialog in which an invited person confirms access to a shared pantry | No. It is restricted to your website and to the Picker API, so it is useless anywhere else |

Neither value gives anyone access to **your** Drive. Every user signs in with **their own** Google account, and Google
grants **them** access to **their own** files, and only to files Spajza created. This is how every
"Sign in with Google" app works.

Users never set anything up; they just click *Sign in → Allow*. Everything is **free**, no credit card needed.

---

## Creating the Google keys (Client ID + API key)

All steps are in the [Google Cloud Console](https://console.cloud.google.com/). Tip: the search bar at the top of the
console finds any page by name (e.g. type "Credentials").

### Step 1 – Create a project

1. Open <https://console.cloud.google.com/> and sign in with your Google account.
2. Click the **project picker** at the top left (next to the Google Cloud logo) → **New project**.
3. Project name: `Spajza` → **Create**.
4. Wait a few seconds, then make sure the new project is selected in the project picker.

### Step 2 – Enable the APIs

**APIs & Services → Library**, then search for each of these and click **Enable**:

| API | Why |
|---|---|
| **Google Drive API** | Creating the "Spajza" folder and spreadsheet, sharing |
| **Google Sheets API** | Reading and writing items and photos |
| **Google Picker API** | The dialog where an invited person selects the shared pantry |

### Step 3 – Configure the consent screen (what users see when signing in)

Open **Google Auth Platform** (search "Google Auth Platform", or *APIs & Services → OAuth consent screen*).
The first time, click **Get started**:

1. **App information**: App name `Spajza`, User support email: your email → Next.
2. **Audience**: **External** → Next.
3. **Contact information**: your email → Next.
4. Accept the policy → **Create**.

Then fill in the remaining pages in the left menu:

- **Branding**
  - App home page: `https://josipskrlec.github.io/Spajza/`
  - Application privacy policy link: `https://josipskrlec.github.io/Spajza/privacy.html`
  - Authorized domains: `josipskrlec.github.io` (usually added automatically)
  - **Do not upload a logo**, because a logo triggers Google's brand verification.
  - **Save**.
- **Data Access → Add or remove scopes**
  - Find and tick `https://www.googleapis.com/auth/drive.file`
    ("See, edit, create, and delete only the specific Google Drive files you use with this app").
  - **Update → Save**. This must be the **only** Drive scope. If `.../auth/drive` (without `.file`) is there, remove it.
- **Audience → Publish app** → Confirm. The status changes to **In production**.
  - Because `drive.file` is a non-sensitive scope, Google does not require verification. Anyone can sign in, no test-user
    list is needed, and users do not see the "Google hasn't verified this app" warning.

### Step 4 – Create the Client ID

1. **Google Auth Platform → Clients → + Create client**.
2. Application type: **Web application**. Name: `Spajza web`.
3. **Authorized JavaScript origins → + Add URI**, add each of these (no path, no trailing `/`):
   - `https://josipskrlec.github.io` (the live site)
   - `http://localhost:5173` (local testing on the PC)
   - `https://192-168-8-137.nip.io:5174` (local testing from a phone on the same Wi-Fi; your PC's IP with dashes)
4. Leave *Authorized redirect URIs* empty → **Create**.
5. Copy the **Client ID** (looks like `123456789-abc….apps.googleusercontent.com`). You can see it again any time
   under *Clients* by clicking the client. **This is `VITE_GOOGLE_CLIENT_ID`.**

> Changes to origins can take up to ~5 minutes to apply.

### Step 5 – Create the API key

1. **APIs & Services → Credentials → + Create credentials → API key**. Copy the key (starts with `AIzaSy…`).
2. Click **Edit API key** (or click the key in the list later) and set the restrictions:
   - Name: `Spajza Picker`
   - **Application restrictions → Websites**, add:
     - `https://josipskrlec.github.io/*`
     - `http://localhost:5173/*`
     - `https://192-168-8-137.nip.io:5174/*`
   - **API restrictions → Restrict key** → tick **Google Picker API** only.
   - **Save**.
3. **This is `VITE_GOOGLE_API_KEY`.**

### Step 6 – Put the keys where the app can find them

| Where | How |
|---|---|
| **GitHub (live site)** | Repo → **Settings → Secrets and variables → Actions → Variables tab → New repository variable**. Add `VITE_GOOGLE_CLIENT_ID` and `VITE_GOOGLE_API_KEY`. Then re-deploy (Actions → *Deploy to GitHub Pages* → **Run workflow**, or push a commit). |
| **Local (your PC)** | Create `.env.local` in the project folder (copy `.env.example`) and fill in both values. `.env.local` is git-ignored. |

> Never put real values in `.env.example`, because that file is committed to GitHub as a template.

### Quick reference

| What | Where in the console |
|---|---|
| Client ID | Google Auth Platform → Clients → (your client) |
| Allowed website addresses for sign-in | Google Auth Platform → Clients → (your client) → Authorized JavaScript origins |
| API key | APIs & Services → Credentials → API keys |
| Allowed website addresses for the API key | APIs & Services → Credentials → (your key) → Application restrictions |
| App name, privacy link | Google Auth Platform → Branding |
| Permissions the app asks for | Google Auth Platform → Data Access |
| Testing / In production | Google Auth Platform → Audience |
| Enabled APIs | APIs & Services → Enabled APIs & services |

---

## Deploying to GitHub Pages

One-time setup in the repo <https://github.com/JosipSkrlec/Spajza> (it must be **public**, since GitHub Pages is free for public repos):

1. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. **Settings → Secrets and variables → Actions → Variables**: `VITE_GOOGLE_CLIENT_ID` and `VITE_GOOGLE_API_KEY` (see Step 6).

Then every push to `main` builds and deploys automatically:

```powershell
git add .
git commit -m "Describe the change"
git push
```

Watch progress in the repo's **Actions** tab. The site is at <https://josipskrlec.github.io/Spajza/>.

---

## Running locally

Requires [Node.js LTS](https://nodejs.org/) (`winget install OpenJS.NodeJS.LTS`) and a filled-in `.env.local`.

```powershell
npm install
npm run dev          # PC:    http://localhost:5173
npm run dev:mobile   # phone: https://192-168-8-137.nip.io:5174 (same Wi-Fi)
```

For the phone: Google sign-in only works on `localhost` or `https`, so `dev:mobile` runs HTTPS with a self-signed
certificate. On the phone, tap *Advanced → Proceed* on the certificate warning. The address is your PC's IP with
dashes + `.nip.io` (e.g. `192.168.8.137` → `192-168-8-137.nip.io`); if your IP changes, update the origins in Step 4 and 5.
If the page does not load, allow `node.exe` through Windows Firewall for private networks.

---

## What it looks like for users

1. Open the link → **Sign in with Google** → **Allow**.
2. **Create my pantry** → a `Spajza` folder with a spreadsheet is created on their Drive.
3. Add items: 📷 photo, name, expiry date, quantity, where it is stored.
4. ⚙️ → **Invite someone to your pantry**: enter the partner's Gmail → **Invite** → **Send** the link.
5. The partner opens the link → **Sign in** → **Join** → selects *Spajza* in Google's dialog → **Select**.
6. Add to home screen: **Android (Chrome)** ⋮ → *Install app*; **iPhone (Safari)** Share → *Add to Home Screen*.

---

## Daily email reminder (optional)

Set up by the pantry owner:

1. ⚙️ → *Open the spreadsheet in Google Sheets* → **Extensions → Apps Script**.
2. Paste [apps-script/Reminder.gs](apps-script/Reminder.gs), put your addresses in `RECIPIENTS`, save.
3. **Project Settings** → Time zone → your time zone.
4. Select the **setUpDailyReminder** function → **Run** → allow access.

---

## Limitations

- **Sign-in lasts about 1 hour** (Google's rule for web apps). After that the last saved state is still shown, and one
  click on *Sign in* is needed to make changes.
- **Photos are downscaled to ~720 px** (~50 KB) because they are stored inside the spreadsheet.
- **Offline**, the last state (with photos) is visible, but nothing can be changed.
- Google limits requests per minute (roughly 300/min for Sheets across the whole app). That is plenty for hundreds of
  users; an increase can be requested for free in the console.

---

## Code structure

| File | Purpose |
|---|---|
| [src/google.ts](src/google.ts) | Google sign-in (`drive.file`) and authenticated requests |
| [src/sheets.ts](src/sheets.ts) | Reading, writing and deleting rows in the spreadsheet |
| [src/inventory.ts](src/inventory.ts) | Creating a pantry, items, sharing |
| [src/photos.ts](src/photos.ts) | Downscaling photos, storing them in the "Photos" sheet, on-device cache |
| [src/picker.ts](src/picker.ts) | Google Picker and joining someone else's pantry |
| [src/App.tsx](src/App.tsx) | Main screen: list, filters, search |
| [src/components/](src/components/) | Item form, settings, sign-in / setup / invite screens |
| [public/privacy.html](public/privacy.html) | Privacy policy (required by Google) |
| [apps-script/Reminder.gs](apps-script/Reminder.gs) | Daily email reminder |
| [.github/workflows/deploy.yml](.github/workflows/deploy.yml) | Automatic build and deploy to GitHub Pages |
