import { formatProductName } from './product-name.mjs';
import { productQuantity } from './quantity.mjs';

const normalize = value => typeof value === 'string' ? value.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase().replace(/[’'`]/g, '').replace(/[^\p{Letter}\p{Number}]+/gu, '-').replace(/^-|-$/g, '') : '';
const definitions = [
  ['The Ordinary', ['TheOrdinary']],
  ['La Roche-Posay', ['La Roche Posay', '理肤泉']],
  ['Avène', ['Avene', '雅漾']],
  ['L’Oréal Paris', ["L'Oreal Paris", 'Loreal Paris', 'L’Oréal', 'Loreal', '欧莱雅']],
  ['Q+A', ['Q and A', 'Q&A']],
  ['The Body Shop', ['TheBodyShop', '美体小铺']],
  ['Trilogy', ['Trilogy 萃乐活', '萃乐活']],
  ['可丽金 COLLGENE', ['COLLGENE', '可丽金', 'Collgene 可丽金']],
  ['Hada Labo Tokyo', ['HadaLaboTokyo', 'Hada Labo', '肌研']],
  ['Dr. Melaxin', ['Dr Melaxin', 'Dr.Melaxin']],
  ['EQQUALBERRY', ['Equalberry']],
  ['Cancer Council', ['CancerCouncil']],
  ['Living Proof', ['LivingProof']],
  ['Bondi Boost', ['BondiBoost']],
  ['Luna Bronze', ['LunaBronze']],
  ['The Jojoba Company', ['Jojoba Company']],
  ['No7', ['No 7']],
  ['Olay', ['玉兰油']],
  ['Clinique', ['倩碧']],
  ['Sukin', []], ['Bouf', []], ['NUXE', []], ['BOOST LAB', []], ['ROH', []],
];
const aliases = new Map(), labels = new Map();
for (const [label, variants] of definitions) {
  const key = normalize(label);
  labels.set(key, label);
  for (const name of [label, ...variants]) aliases.set(normalize(name), key);
}

/** Exact canonical alias matching; never a product-name or substring search. */
export function brandKey(name) {
  const key = normalize(name);
  return aliases.get(key) || key;
}

export function brandGroups(products) {
  const groups = new Map(), variants = new Map();
  for (const product of products) {
    const key = brandKey(product.brand);
    if (!key) continue;
    if (!groups.has(key)) {
      groups.set(key, { key, name: labels.get(key) || product.brand.trim(), records: 0, quantity: 0, productCount: 0 });
      variants.set(key, new Set());
    }
    const group = groups.get(key);
    group.records++;
    group.quantity += productQuantity(product);
    // Stock split by opening/expiry dates is still one product. Quantity never
    // changes the number of distinct names/specifications in a brand.
    const name = formatProductName(product.name).normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
    const volume = String(product.volume || '').normalize('NFKC').replace(/\s+/gu, '').toLowerCase();
    variants.get(key).add(JSON.stringify([name, volume]));
    group.productCount = variants.get(key).size;
  }
  return [...groups.values()].sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }));
}

export function brandLogoFor(brand, logos) {
  return logos.get(brand.key) || null;
}

export function resolveBrandFilter(products, requested) {
  const key = brandKey(requested);
  return key ? brandGroups(products).find(group => group.key === key) || null : null;
}

export function brandHref(key) { return `#brand?brand=${encodeURIComponent(brandKey(key))}`; }

export function brandRoute(hash) {
  const [rawView, ...query] = String(hash || '').replace(/^#/, '').split('?');
  let view = ['overview', 'products', 'samples', 'brand', 'reminders', 'finished'].includes(rawView) ? rawView : 'overview';
  const values = new URLSearchParams(query.join('?')).getAll('brand');
  const brand = ['products', 'brand'].includes(view) && values.length === 1 && values[0].length <= 160 ? brandKey(values[0]) : '';
  if (view === 'products' && brand) view = 'brand';
  if (view === 'brand' && !brand) view = 'overview';
  return { view, brand };
}

export function parseBrandLogos(manifest) {
  const result = new Map();
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return result;
  for (const [name, entry] of Object.entries(manifest)) {
    const key = brandKey(name);
    if (!key || !entry || typeof entry !== 'object' || typeof entry.src !== 'string') continue;
    // Only trusted local image paths; manifest links never become navigation targets.
    if (!/^brand-logos\/[A-Za-z0-9][A-Za-z0-9._-]*\.(svg|png|jpe?g|webp|avif)$/i.test(entry.src)) continue;
    result.set(key, { src: `/${entry.src}`, ...(entry.tone === 'light' ? { tone: 'light' } : {}) });
  }
  return result;
}

export async function loadBrandLogos({ fetchImpl = fetch, signal } = {}) {
  try {
    const response = await fetchImpl('/brand-logos.json', { cache: 'no-cache', redirect: 'error', signal });
    return response.ok ? parseBrandLogos(await response.json()) : new Map();
  } catch { return new Map(); }
}
