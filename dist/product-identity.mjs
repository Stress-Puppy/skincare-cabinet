import { formatProductName } from './product-name.mjs';
import { normalizeDate } from './parser.mjs';
import { productPackSize } from './pack-size.mjs';

const textKey = value => typeof value === 'string'
  ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
  : '';

function volumeKey(value) {
  // Formatting/unit aliases only: never convert total volume, infer package
  // count, or erase punctuation/strengths that may distinguish two products.
  return textKey(value)
    .replace(/(\d)\s*毫升/g, '$1ml')
    .replace(/(\d)\s*克/g, '$1g')
    .replace(/\s+/g, '');
}

function dateKey(value) {
  const text = textKey(value);
  if (!text) return '';
  return normalizeDate(text) || `invalid:${text}`;
}

/** Stable strict identity for repeated entry, independent of quantity and IDs.
 * Missing fields match only other missing fields, never known values. Dates
 * retain their stated precision: 2028-08 is distinct from 2028-08-31.
 */
export function productIdentity(product) {
  if (!product || typeof product !== 'object') return null;
  const name = textKey(formatProductName(product.name));
  if (!name) return null;
  const volume = volumeKey(product.volume);
  const normalized = { ...product, name, volume };
  if (typeof product.packSize === 'string') normalized.packSize = textKey(product.packSize);
  return JSON.stringify([
    name,
    textKey(product.brand),
    volume,
    productPackSize(normalized),
    dateKey(product.expiryDate),
    dateKey(product.openedDate),
    textKey(product.status) || 'unopened',
  ]);
}
