import { CLIENT_ID } from './config';

/**
 * Prijava preko Google Identity Services (token model, sve u browseru, bez servera).
 *
 * Scope "drive.file" = app vidi SAMO datoteke koje je sam napravio ili koje je korisnik
 * odabrao u Google Pickeru. Google ga ne smatra osjetljivim, pa app može biti objavljen
 * ("In production") bez verifikacije i bez popisa test korisnika.
 *
 * Pristupni token vrijedi ~1 sat; nakon toga treba jedan klik na "Prijavi se".
 */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const TOKEN_KEY = 'inv.token';
const SAFETY_MS = 60_000;

interface StoredToken {
  token: string;
  exp: number;
  email?: string;
  name?: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type GoogleOAuth2 = any;
type TokenClient = any;

let current: StoredToken | null = readStored();
let tokenClient: TokenClient | null = null;
let oauth2: GoogleOAuth2 | null = null;
let pending: { resolve: () => void; reject: (e: Error) => void } | null = null;
const listeners = new Set<() => void>();

function readStored(): StoredToken | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    return raw ? (JSON.parse(raw) as StoredToken) : null;
  } catch {
    return null;
  }
}

function persist() {
  if (current) localStorage.setItem(TOKEN_KEY, JSON.stringify(current));
  else localStorage.removeItem(TOKEN_KEY);
  listeners.forEach((l) => l());
}

export class AuthError extends Error {}

/** 403/404 na datoteci: app (za ovog korisnika) nema pristup – treba je odabrati u Pickeru ili je vlasnik nije podijelio. */
export class AccessError extends Error {}

export function accessToken(): string | null {
  return isSignedIn() && current ? current.token : null;
}

export function isSignedIn(): boolean {
  return !!current && current.exp - Date.now() > SAFETY_MS;
}

export function msUntilExpiry(): number {
  return current ? Math.max(0, current.exp - Date.now() - SAFETY_MS) : 0;
}

export function currentUser(): { email?: string; name?: string } | null {
  return current ? { email: current.email, name: current.name } : null;
}

export function onAuthChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function waitForGis(): Promise<GoogleOAuth2> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const check = () => {
      const g = (window as any).google?.accounts?.oauth2;
      if (g) resolve(g);
      else if (Date.now() - started > 15_000) reject(new Error('Google prijava se nije učitala. Provjeri internetsku vezu.'));
      else setTimeout(check, 100);
    };
    check();
  });
}

let initPromise: Promise<void> | null = null;

/** Pripremi token client unaprijed, da se popup može otvoriti odmah na klik (inače ga mobiteli blokiraju). */
export function initAuth(): Promise<void> {
  if (!initPromise) {
    initPromise = doInitAuth().catch((e) => {
      initPromise = null;
      throw e;
    });
  }
  return initPromise;
}

async function doInitAuth(): Promise<void> {
  if (!CLIENT_ID || tokenClient) return;
  oauth2 = await waitForGis();
  tokenClient = oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPE,
    callback: (resp: any) => void handleTokenResponse(resp),
    error_callback: (err: any) => {
      const p = pending;
      pending = null;
      const msg =
        err?.type === 'popup_closed'
          ? 'Prijava je prekinuta.'
          : err?.type === 'popup_failed_to_open'
            ? 'Browser je blokirao prozor za prijavu. Dozvoli pop-up prozore za ovu stranicu.'
            : `Prijava nije uspjela (${err?.type ?? 'nepoznata greška'}).`;
      p?.reject(new Error(msg));
    },
  });
}

async function handleTokenResponse(resp: any) {
  const p = pending;
  pending = null;
  if (resp.error) {
    p?.reject(new Error(resp.error_description || resp.error));
    return;
  }
  if (!oauth2.hasGrantedAllScopes(resp, SCOPE)) {
    p?.reject(new Error('Za rad aplikacije potrebno je dozvoliti pristup (kvačica za Google Drive na ekranu prijave).'));
    return;
  }
  current = {
    token: resp.access_token,
    exp: Date.now() + Number(resp.expires_in ?? 3600) * 1000,
    email: current?.email,
    name: current?.name,
  };
  try {
    const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)', {
      headers: { Authorization: `Bearer ${current.token}` },
    });
    if (res.ok) {
      const data = await res.json();
      current.email = data.user?.emailAddress;
      current.name = data.user?.displayName;
    }
  } catch {
    /* nije kritično */
  }
  persist();
  p?.resolve();
}

/** Mora se pozvati izravno iz onClick handlera. */
export function signIn(): Promise<void> {
  if (!tokenClient) {
    return Promise.reject(new Error('Google prijava još nije spremna. Pokušaj ponovno za trenutak.'));
  }
  return new Promise((resolve, reject) => {
    pending?.reject(new Error('Prijava je prekinuta.'));
    pending = { resolve, reject };
    tokenClient.requestAccessToken({ prompt: '', login_hint: current?.email });
  });
}

export function signOut() {
  if (current?.token && oauth2) {
    try {
      oauth2.revoke(current.token, () => {});
    } catch {
      /* ignore */
    }
  }
  current = null;
  persist();
}

function expireToken() {
  if (current) {
    current.exp = 0;
    persist();
  }
}

/** fetch s Google tokenom; na 401 baca AuthError i označi token kao istekao. */
export async function gfetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (!isSignedIn() || !current) {
    expireToken();
    throw new AuthError('Prijava je istekla. Prijavi se ponovno.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${current.token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    expireToken();
    throw new AuthError('Prijava je istekla. Prijavi se ponovno.');
  }
  if (!res.ok) {
    let msg = '';
    try {
      const body = await res.json();
      msg = body?.error?.message ?? '';
    } catch {
      /* ignore */
    }
    if (/has not been used|is disabled|SERVICE_DISABLED/i.test(msg)) {
      throw new Error(`API nije uključen u Google Cloud konzoli: ${msg}`);
    }
    if (res.status === 403 || res.status === 404) {
      throw new AccessError(msg || 'Nemaš pristup ovoj datoteci.');
    }
    throw new Error(msg || `Greška ${res.status}`);
  }
  return res;
}

export async function gjson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await gfetch(url, init);
  return (await res.json()) as T;
}
