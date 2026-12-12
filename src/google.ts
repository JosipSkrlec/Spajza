import { CLIENT_ID } from './config';

/**
 * Sign-in via Google Identity Services (token model, entirely in the browser, no server).
 *
 * The "drive.file" scope means the app ONLY sees files it created itself or that the user
 * selected in Google Picker. Google does not consider it sensitive, so the app can be published
 * ("In production") without verification and without a test-user list.
 *
 * The access token is valid for ~1 hour; after that, one click on "Sign in" is needed.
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

/** 403/404 on a file: the app has no access for this user – it must be selected in the Picker, or the owner has not shared it. */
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
      else if (Date.now() - started > 15_000) reject(new Error('Google sign-in failed to load. Check your internet connection.'));
      else setTimeout(check, 100);
    };
    check();
  });
}

let initPromise: Promise<void> | null = null;

/** Prepares the token client ahead of time, so the popup can open right on click (otherwise phones block it). */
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
          ? 'Sign-in was cancelled.'
          : err?.type === 'popup_failed_to_open'
            ? 'The browser blocked the sign-in window. Allow pop-ups for this site.'
            : `Sign-in failed (${err?.type ?? 'unknown error'}).`;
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
    p?.reject(new Error('The app needs permission to work (the Google Drive checkbox on the sign-in screen).'));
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
    /* not critical */
  }
  persist();
  p?.resolve();
}

/** Must be called directly from an onClick handler. */
export function signIn(): Promise<void> {
  if (!tokenClient) {
    return Promise.reject(new Error('Google sign-in is not ready yet. Try again in a moment.'));
  }
  return new Promise((resolve, reject) => {
    pending?.reject(new Error('Sign-in was cancelled.'));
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

/** fetch with the Google token; on 401 throws AuthError and marks the token as expired. */
export async function gfetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (!isSignedIn() || !current) {
    expireToken();
    throw new AuthError('Your session has expired. Please sign in again.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${current.token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    expireToken();
    throw new AuthError('Your session has expired. Please sign in again.');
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
      throw new Error(`An API is not enabled in the Google Cloud Console: ${msg}`);
    }
    if (res.status === 403 || res.status === 404) {
      throw new AccessError(msg || 'You do not have access to this file.');
    }
    throw new Error(msg || `Error ${res.status}`);
  }
  return res;
}

export async function gjson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await gfetch(url, init);
  return (await res.json()) as T;
}
