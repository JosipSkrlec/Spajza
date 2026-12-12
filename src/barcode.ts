import { fold } from './emoji';

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Barcode scanning + product lookup.
 *
 * Scanning uses the browser's built-in BarcodeDetector (Chrome on Android). Browsers without it (iPhone, most
 * desktops) simply do not show the scan button; a scanning library could be added later for them.
 *
 * Lookup uses Open Food Facts (https://world.openfoodfacts.org), a free, open product database with no API key.
 * Only the barcode number is sent; nothing about the user. Barcodes never contain the expiry date.
 */

export const BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

export function barcodeSupported(): boolean {
  return typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
}

export function createDetector(): { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> } {
  const Detector = (window as any).BarcodeDetector;
  return new Detector({ formats: BARCODE_FORMATS });
}

export interface Product {
  name: string;
  quantity: string;
  imageUrl: string;
}

/** Looks a barcode up in Open Food Facts. Returns null if the product is not in the database. */
export async function lookupProduct(code: string): Promise<Product | null> {
  const fields = 'product_name,product_name_hr,product_name_en,generic_name,brands,quantity,image_front_url';
  const res = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`,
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

/** Downloads the product photo; null if it fails (e.g. the image server refuses cross-origin requests). */
export async function fetchProductImage(url: string): Promise<Blob | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.type.startsWith('image/') ? blob : null;
  } catch {
    return null;
  }
}
