# 🥕 Spajza

Web aplikacija za praćenje namirnica kod kuće: slika, rok trajanja i upozorenje kad nešto uskoro ističe.
Radi na mobitelu i PC-u, a na mobitelu se može dodati na početni zaslon kao prava aplikacija.

- **Nema servera ni baze.** Svaki korisnik ima svoju Spajzu, tablicu na **svom** Google Driveu (i slike su u njoj).
- **Dijeljenje:** vlasnik pozove nekoga (npr. curu) i oboje pišu u istu tablicu.
- **Autor aplikacije ne vidi ničije podatke.**

```
Korisnik A (napravi Spajzu)              Korisnik B (dobije link)
   │ Prijavi se → Dozvoli                   │ Otvori link → Prijavi se → Dozvoli → odaberi "Spajza"
   ▼                                        ▼
   Google Drive korisnika A:  📁 Spajza / 📊 Spajza (tablica)
                                 ├─ list Namirnice
                                 ├─ list Slike
                                 └─ list Postavke
```

---

## Zašto ti (autor) trebaš Google Cloud projekt

Da bi bilo koja stranica smjela pitati korisnika "smijem li u tvoj Google Drive?", Google mora znati
**koja je to aplikacija**. Zato ti, jednom, registriraš Spajzu kod Googlea. Dobiješ:

| Što | Čemu služi | Je li tajna? |
|---|---|---|
| **Client ID** | "Osobna iskaznica" aplikacije. Na ekranu prijave korisnik vidi "Spajza želi pristup…" | Ne. Isti je za sve korisnike i vidi se u kodu stranice |
| **API ključ** | Treba ga Googleov prozor za odabir (Picker), u kojem pozvana osoba potvrdi pristup zajedničkoj Spajzi | Ne. Ograničen je na tvoju adresu, drugdje ne radi |

Ni jedno ni drugo **ne daje pristup tvom Driveu**. Svaki korisnik se prijavi **svojim** računom i Google
njemu (ne tebi) da pristup **njegovim** datotekama, i to samo onima koje je Spajza napravila.
Ovako rade sve aplikacije s tipkom "Prijavi se s Googleom".

Korisnici ne podešavaju ništa: samo kliknu *Prijavi se → Dozvoli*. Sve je **besplatno**, bez kartice.

---

## Koraci (jednom)

### 1. GitHub repozitorij

Repo: <https://github.com/JosipSkrlec/Spajza> (mora biti **javni**, inače GitHub Pages nije besplatan).

U repou: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Adresa aplikacije bit će `https://josipskrlec.github.io/Spajza/`.

### 2. Google Cloud projekt

Na <https://console.cloud.google.com/> (već imaš projekt, samo provjeri/dopuni):

1. **APIs & Services → Library**: uključi **Google Drive API**, **Google Sheets API** i **Google Picker API**.
2. **Google Auth Platform → Branding**:
   - App name: `Spajza`, User support email: tvoj mail
   - App home page: `https://josipskrlec.github.io/Spajza/`
   - Privacy policy: `https://josipskrlec.github.io/Spajza/privatnost.html`
   - Logo **nemoj** stavljati, jer logo traži Googleovu provjeru.
3. **Google Auth Platform → Data Access → Add or remove scopes**: ostavi **samo**
   `https://www.googleapis.com/auth/drive.file`. Ako postoji `.../auth/drive` (bez `.file`), makni ga.
4. **Google Auth Platform → Audience → Publish app** → potvrdi. Status je **In production**.
   Sada se svatko može prijaviti, bez popisa test korisnika i bez upozorenja "app nije verificiran".
5. **Google Auth Platform → Clients → tvoj Web client → Authorized JavaScript origins**:
   - `https://josipskrlec.github.io`
   - `http://localhost:5173` (za probu na PC-u)
   - `https://192-168-8-137.nip.io:5174` (za probu s mobitela preko Wi-Fija; IP tvog PC-a s crticama)
6. **APIs & Services → Credentials → Create credentials → API key**, pa ga uredi:
   - Application restrictions → **Websites**: `https://josipskrlec.github.io/*`, `http://localhost:5173/*`,
     `https://192-168-8-137.nip.io:5174/*`
   - API restrictions → **Restrict key → Google Picker API**
   - kopiraj ključ

### 3. Ključevi u GitHub

U repou: **Settings → Secrets and variables → Actions → tab Variables → New repository variable**:

| Name | Value |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | Client ID (`…apps.googleusercontent.com`) |
| `VITE_GOOGLE_API_KEY` | API ključ iz koraka 2.6 |

Upiši ih i u `.env.local` u ovom folderu, za lokalnu probu.

### 4. Objava

Ovaj folder je već povezan s GitHub repoom. U terminalu u ovom folderu (ili u GitHub Desktopu: Commit → Push):

```powershell
git add .
git commit -m "Spajza"
git push -u origin main
```

U repou otvori tab **Actions** i pričekaj zelenu kvačicu (oko 1 minuta). Gotovo: `https://josipskrlec.github.io/Spajza/`.

Svaki sljedeći `git push` automatski objavi novu verziju.

---

## Kako to izgleda korisniku

1. Otvori link → **Prijavi se Google računom** → **Dozvoli**.
2. **Napravi moju Spajzu** → na njegovom Driveu nastaje folder `Spajza` s tablicom.
3. Dodaje proizvode: 📷 slika, naziv, rok, količina, gdje stoji.
4. ⚙️ → **Pozovi nekoga u Spajzu**: upiše curin Gmail → **Pozovi** → **Pošalji** link.
5. Cura otvori link → **Prijavi se** → **Pridruži se** → u Googleovom prozoru odabere *Spajza* → **Select**.
6. Na početni zaslon: **Android (Chrome)** ⋮ → *Instaliraj aplikaciju*; **iPhone (Safari)** Dijeli → *Dodaj na početni zaslon*.

## Lokalna proba

Potreban je [Node.js LTS](https://nodejs.org/) (`winget install OpenJS.NodeJS.LTS`).

```powershell
npm install
npm run dev            # PC:      http://localhost:5173
npm run dev:mobitel    # mobitel: https://192-168-8-137.nip.io:5174 (isti Wi-Fi)
```

Za mobitel: na upozorenju o certifikatu klikni *Napredno → Nastavi*. Ako se stranica ne učita, dozvoli
`node.exe` u Windows vatrozidu za privatne mreže.

## Dnevni mail s podsjetnikom (neobavezno, za vlasnika Spajze)

1. ⚙️ → *Otvori tablicu u Google Sheets* → **Extensions → Apps Script**.
2. Zalijepi [apps-script/Podsjetnik.gs](apps-script/Podsjetnik.gs), upiši adrese u `PRIMATELJI`, spremi.
3. **Project Settings** → Time zone → *Central European Time – Zagreb*.
4. Odaberi funkciju **postaviDnevniPodsjetnik** → **Run** → dozvoli.

## Ograničenja

- **Prijava traje oko 1 sat** (Googleovo pravilo za web aplikacije). Nakon toga se vidi zadnje stanje, a za
  promjene treba jedan klik na *Prijavi se*.
- **Slike su smanjene na ~720 px** (~50 KB) jer se spremaju u tablicu.
- **Bez interneta** se vidi zadnje stanje sa slikama, ali se ne može mijenjati.
- Google ograničava broj zahtjeva po minuti (za tablice otprilike 300 u minuti za cijelu aplikaciju). Za stotine
  korisnika to je dovoljno, a povećanje se po potrebi besplatno zatraži u konzoli.

## Struktura koda

| Datoteka | Što radi |
|---|---|
| [src/google.ts](src/google.ts) | Google prijava (`drive.file`) i pozivi s tokenom |
| [src/sheets.ts](src/sheets.ts) | Čitanje, pisanje i brisanje redova u tablici |
| [src/inventory.ts](src/inventory.ts) | Kreiranje Spajze, namirnice, dijeljenje |
| [src/photos.ts](src/photos.ts) | Smanjivanje slika, spremanje u list "Slike", cache na uređaju |
| [src/picker.ts](src/picker.ts) | Googleov prozor za odabir i pridruživanje tuđoj Spajzi |
| [src/App.tsx](src/App.tsx) | Glavni ekran: popis, filteri, pretraga |
| [src/components/](src/components/) | Forma proizvoda, postavke, ekrani za prijavu, postavljanje i pozivnicu |
| [public/privatnost.html](public/privatnost.html) | Pravila privatnosti (link traži Google) |
| [apps-script/Podsjetnik.gs](apps-script/Podsjetnik.gs) | Dnevni mail podsjetnik |
| [.github/workflows/deploy.yml](.github/workflows/deploy.yml) | Automatski build i objava na GitHub Pages |
