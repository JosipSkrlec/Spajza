import { fold } from './emoji';

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Barcode scanning + product lookup.
 *
 * Scanning works on every device:
 *  - Chrome on Android has a built-in BarcodeDetector, which is used when it supports product barcodes.
 *  - Everywhere else (iPhone, desktops) the `barcode-detector` library provides the same API using ZXing compiled to
 *    WebAssembly. It is loaded only when the user starts scanning, and the .wasm file is served from this site
 *    (not from a CDN), so scanning does not depend on a third-party server.
 *
 * Lookup uses Open Food Facts (https://world.openfoodfacts.org), a free, open product database with no API key.
 * Only the barcode number is sent; nothing about the user. Barcodes never contain the expiry date.
 */

export const BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

export interface Detector {
  detect: (source: ImageBitmapSource) => Promise<{ rawValue: string }[]>;
}

/** Live scanning needs a camera API (HTTPS + a browser that supports it). Without it, a photo can still be scanned. */
export function cameraAvailable(): boolean {
  return !!navigator.mediaDevices?.getUserMedia;
}

let detectorPromise: Promise<Detector> | null = null;

/** The built-in detector if it reads product barcodes, otherwise the WebAssembly one (loaded on first use). */
export function getDetector(): Promise<Detector> {
  if (!detectorPromise) {
    detectorPromise = createDetector().catch((e) => {
      detectorPromise = null;
      throw e;
    });
  }
  return detectorPromise;
}

async function createDetector(): Promise<Detector> {
  const Native = (window as any).BarcodeDetector;
  if (Native?.getSupportedFormats) {
    try {
      const supported: string[] = await Native.getSupportedFormats();
      const formats = BARCODE_FORMATS.filter((f) => supported.includes(f));
      if (formats.length) return new Native({ formats });
    } catch {
      /* fall back to the library */
    }
  }
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
    },
  });
  return new BarcodeDetector({ formats: BARCODE_FORMATS as any });
}

/** Reads a barcode from a photo (fallback when the live camera is not available). */
export async function detectInImage(file: Blob): Promise<string | null> {
  const detector = await getDetector();
  const bitmap = await createImageBitmap(file);
  try {
    const codes = await detector.detect(bitmap);
    return codes[0]?.rawValue || null;
  } finally {
    bitmap.close();
  }
}

/** fetch() that gives up after `ms`, so a slow server cannot leave the form waiting forever. */
function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

export interface Product {
  name: string;
  quantity: string;
  imageUrl: string;
}

/** Looks a barcode up in Open Food Facts. Returns null if the product is not in the database. */
export async function lookupProduct(code: string): Promise<Product | null> {
  const fields = 'product_name,product_name_hr,product_name_en,generic_name,brands,quantity,image_front_url';
  const res = await fetchWithTimeout(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`,
    15_000,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const p = data?.product;
  if (data?.status !== 1 || !p) return null;

  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  let name = str(p.product_name_hr) || str(p.product_name) || str(p.product_name_en) || str(p.generic_name);
  const brand = str(p.brands).split(',')[0]?.trim() ?? '';
  if (brand && !fold(name).includes(fold(brand))) name = name ? `${brand} ${name}` : brand;
  if (!name) return null;

  // Packages print an "℮" (estimated quantity) after the amount: "400 g ℮", which the database often has as "400 g e".
  const quantity = str(p.quantity).replace(/\s+(e|℮)$/i, '');
  return { name, quantity, imageUrl: str(p.image_front_url) };
}

/** Downloads the product photo; null if it fails or takes longer than 20 s. */
export async function fetchProductImage(url: string): Promise<Blob | null> {
  if (!url) return null;
  try {
    const res = await fetchWithTimeout(url, 20_000);
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.type.startsWith('image/') ? blob : null;
  } catch {
    return null;
  }
}
