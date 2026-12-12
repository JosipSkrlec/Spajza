import { useEffect, useState } from 'react';
import { isSignedIn } from './google';
import { tr } from './i18n';
import { appendValues, batchGetValues, deleteRow, findRow, getValues, sheetIdByTitle } from './sheets';

/**
 * Photos live inside the spreadsheet itself ("Photos" sheet): row = [key, base64 part 1, base64 part 2, ...].
 * A cell holds at most 50,000 characters, so a photo (~40-70 KB) is split across several cells.
 * Why not separate files on Drive: with "drive.file" access the app could not see photos added by
 * the partner (each user only sees files that their own copy of the app created).
 *
 * On the device, photos are kept in Cache Storage so they show instantly next time (even offline).
 */
export const PHOTOS_SHEET = 'Photos';
const CHUNK = 45_000;
const MAX_CHUNKS = 20; // columns B..U
const LAST_COL = 'U';

const CACHE_NAME = 'spajza-photos-v1';
const memory = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const cacheKey = (key: string) => `${location.origin}/__photos/${key}`;
const hasCacheApi = () => typeof caches !== 'undefined';

let source: string | null = null;

/** Which spreadsheet photos are read from (set by App when it connects to a pantry). */
export function setPhotoSource(spreadsheetId: string | null) {
  source = spreadsheetId;
}

/* ---------- base64 ---------- */

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(new Error(tr().errPhotoRead));
    r.readAsDataURL(blob);
  });
}

function base64ToBlob(b64: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: 'image/jpeg' });
}

/* ---------- Saving / deleting ---------- */

export async function rememberPhoto(key: string, blob: Blob) {
  memory.set(key, URL.createObjectURL(blob));
  try {
    if (hasCacheApi()) {
      const c = await caches.open(CACHE_NAME);
      await c.put(cacheKey(key), new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } }));
    }
  } catch {
    /* not critical */
  }
}

export async function savePhoto(spreadsheetId: string, key: string, blob: Blob): Promise<void> {
  const b64 = await blobToBase64(blob);
  const chunks: string[] = [];
  for (let i = 0; i < b64.length; i += CHUNK) chunks.push(b64.slice(i, i + CHUNK));
  if (chunks.length > MAX_CHUNKS) throw new Error(tr().errPhotoTooLarge);
  await sheetIdByTitle(spreadsheetId, PHOTOS_SHEET, true); // make sure the "Photos" sheet exists
  await appendValues(spreadsheetId, `${PHOTOS_SHEET}!A:${LAST_COL}`, [[key, ...chunks]]);
  await rememberPhoto(key, blob);
}

export async function deletePhoto(spreadsheetId: string, key: string): Promise<void> {
  const row = await findRow(spreadsheetId, PHOTOS_SHEET, key);
  if (row) await deleteRow(spreadsheetId, PHOTOS_SHEET, row);
  memory.delete(key);
  if (hasCacheApi()) await (await caches.open(CACHE_NAME)).delete(cacheKey(key));
}

/* ---------- Loading (batched: one request for all missing photos) ---------- */

let queue = new Map<string, (url: string | null) => void>();
let timer: number | null = null;

function enqueue(key: string): Promise<string | null> {
  return new Promise((resolve) => {
    queue.set(key, resolve);
    if (timer === null) timer = window.setTimeout(flush, 40);
  });
}

async function flush() {
  timer = null;
  const batch = queue;
  queue = new Map();
  const sheet = source;
  if (!sheet || !isSignedIn()) {
    batch.forEach((resolve) => resolve(null));
    return;
  }
  try {
    const col = await getValues(sheet, `${PHOTOS_SHEET}!A:A`);
    const rowOf = new Map<string, number>();
    col.forEach((r, i) => rowOf.set(String(r[0] ?? ''), i + 1));
    const wanted = [...batch.keys()].filter((k) => rowOf.has(k));
    batch.forEach((resolve, k) => {
      if (!rowOf.has(k)) resolve(null);
    });
    if (!wanted.length) return;
    const ranges = wanted.map((k) => `${PHOTOS_SHEET}!B${rowOf.get(k)}:${LAST_COL}${rowOf.get(k)}`);
    const results = await batchGetValues(sheet, ranges);
    for (let i = 0; i < wanted.length; i++) {
      const key = wanted[i];
      const b64 = (results[i]?.[0] ?? []).map((c) => String(c ?? '')).join('');
      if (!b64) {
        batch.get(key)!(null);
        continue;
      }
      await rememberPhoto(key, base64ToBlob(b64));
      batch.get(key)!(memory.get(key) ?? null);
    }
  } catch {
    batch.forEach((resolve) => resolve(null));
  }
}

async function loadPhoto(key: string): Promise<string | null> {
  if (hasCacheApi()) {
    try {
      const hit = await (await caches.open(CACHE_NAME)).match(cacheKey(key));
      if (hit) {
        const url = URL.createObjectURL(await hit.blob());
        memory.set(key, url);
        return url;
      }
    } catch {
      /* ignore */
    }
  }
  return enqueue(key);
}

export function getPhotoUrl(key: string): Promise<string | null> {
  const m = memory.get(key);
  if (m) return Promise.resolve(m);
  let p = inflight.get(key);
  if (!p) {
    p = loadPhoto(key)
      .catch(() => null)
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

/** `retryKey` changes after sign-in, so photos that were not cached are fetched again. */
export function usePhotoUrl(key: string | undefined, retryKey?: unknown): string | null {
  const [url, setUrl] = useState<string | null>(() => (key ? memory.get(key) ?? null : null));
  useEffect(() => {
    if (!key) {
      setUrl(null);
      return;
    }
    let alive = true;
    void getPhotoUrl(key).then((u) => {
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [key, retryKey]);
  return url;
}

/* ---------- Downscaling ---------- */

/** Shrinks a phone photo (often 3-8 MB) to a ~40-70 KB JPEG, plenty for display on a phone. */
export async function compressImage(file: Blob, maxSize = 720, quality = 0.62): Promise<Blob> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(tr().errPhotoProcess);
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(tr().errPhotoProcess))), 'image/jpeg', quality),
    );
  } finally {
    URL.revokeObjectURL(src);
  }
}
