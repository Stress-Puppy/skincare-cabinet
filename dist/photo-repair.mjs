import { formatProductName } from './product-name.mjs';

const normalized = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');
const key = p => ['brand', 'name', 'volume'].map(field => normalized(field === 'name' ? formatProductName(p[field]) : p[field])).join('\u0000');

/** Require the product and specification to match; never replace an existing photo. */
export function findPhotoRepairs(products, catalog = []) {
  return products.flatMap(product => {
    if (product.photo instanceof Blob || product.originalPhoto instanceof Blob) return [];
    const matches = catalog.filter(candidate => key(candidate) === key(product)
      && (!product.packSize || !candidate.packSize || product.packSize === candidate.packSize));
    return matches.length === 1 ? [{ product, candidate: matches[0] }] : [];
  });
}
