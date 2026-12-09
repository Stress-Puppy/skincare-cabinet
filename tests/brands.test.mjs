import test from 'node:test';
import assert from 'node:assert/strict';
import { brandKey, brandGroups, brandLogoFor, brandHref, brandRoute, resolveBrandFilter, parseBrandLogos, loadBrandLogos } from '../dist/brands.mjs';
import { withoutPreparedBatch } from '../dist/prepared-batches.mjs';

test('brand aliases match exactly across accents, punctuation and explicit Chinese names', () => {
  for (const names of [['Avène', 'AVENE', '雅漾'], ['La Roche-Posay', 'La Roche Posay', '理肤泉'], ['Q+A', 'Q + A', 'Q and A'], ['Trilogy', 'Trilogy 萃乐活', '萃乐活'], ['可丽金 COLLGENE', 'COLLGENE', '可丽金'], ['L’Oréal Paris', "L'Oreal Paris", '欧莱雅']]) {
    assert.equal(new Set(names.map(brandKey)).size, 1);
  }
  assert.notEqual(brandKey('The Ordinary'), brandKey('Ordinary'));
  assert.notEqual(brandKey('The Body Shop'), brandKey('The Body Shoppe'));
  assert.equal(brandKey(null), '');
});

test('the directory derives only from current records, groups aliases, and includes every status', () => {
  const rows = [{ brand: 'Avène', quantity: 2, status: 'finished' }, { brand: '雅漾', quantity: 1, status: 'unopened' }, { brand: 'New Brand', status: 'opened' }, { brand: '' }, { name: 'Avène product but no brand' }];
  const groups = brandGroups(rows);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups.find(g => g.key === 'avene'), { key: 'avene', name: 'Avène', records: 2, quantity: 3, productCount: 1 });
  assert.equal(brandGroups(rows.slice(2)).length, 1);
  assert.equal(brandGroups([...rows, { brand: 'Another Brand' }]).length, 3);
});

test('single-product brands display available logos regardless of bottle count', () => {
  const logos = parseBrandLogos({ Clinique: { src: 'brand-logos/clinique.svg' } });
  const [brand] = brandGroups([{ brand: 'Clinique', name: 'Lotion', volume: '15 mL', quantity: 2 }]);
  assert.equal(brand.productCount, 1);
  assert.equal(brand.quantity, 2);
  assert.deepEqual(brandLogoFor(brand, logos), { src: '/brand-logos/clinique.svg' });
  assert.equal(brandLogoFor(brand, new Map()), null);
});

test('distinct products ignore stock dates, normalize English case/spacing, and retain different sizes', () => {
  const rows = [
    { brand: 'Avène', name: '  FACE   CREAM  ', volume: '５０ mL', quantity: 2, expiryDate: '2027-08' },
    { brand: '雅漾', name: 'face cream', volume: '50ml', quantity: 1, expiryDate: '2028-09', openedDate: '2026-11-01' },
  ];
  const logos = parseBrandLogos({ Avène: { src: 'brand-logos/avene.svg' } });
  const [oneProduct] = brandGroups(rows);
  assert.equal(oneProduct.records, 2);
  assert.equal(oneProduct.productCount, 1);
  assert.equal(oneProduct.quantity, 3);
  assert.deepEqual(brandLogoFor(oneProduct, logos), { src: '/brand-logos/avene.svg' });
  const [twoSizes] = brandGroups([...rows, { brand: 'Avène', name: 'Face Cream', volume: '15 mL' }]);
  assert.equal(twoSizes.productCount, 2);
  assert.deepEqual(brandLogoFor(twoSizes, logos), { src: '/brand-logos/avene.svg' });
  assert.equal(brandGroups([...rows, { brand: 'Avène', name: 'Other Cream', volume: '50 mL' }])[0].productCount, 2);
});

test('a chosen brand selects whole-brand identity without searching product text', () => {
  const rows = [{ brand: 'La Roche-Posay', name: 'A' }, { brand: '理肤泉', name: 'B' }, { brand: 'Other', name: 'La Roche-Posay' }];
  const selected = resolveBrandFilter(rows, 'La Roche Posay');
  assert.equal(selected.records, 2);
  assert.deepEqual(rows.filter(p => brandKey(p.brand) === selected.key).map(p => p.name), ['A', 'B']);
  assert.equal(resolveBrandFilter(rows, 'unknown'), null);
  assert.equal(resolveBrandFilter([], 'avene'), null);
});

test('brand URLs round-trip for refresh/back and do not conflict with prepared-batch queries', () => {
  for (const name of ['Avène', 'Q+A', '可丽金 COLLGENE', 'New Brand']) {
    const href = brandHref(name);
    assert.deepEqual(brandRoute(href), { view: 'brand', brand: brandKey(name) });
    const url = 'http://127.0.0.1:4173/?batch=example' + href;
    assert.equal(withoutPreparedBatch(url), '/' + href);
  }
  assert.deepEqual(brandRoute('#overview?brand=avene'), { view: 'overview', brand: '' });
  assert.deepEqual(brandRoute('#products?brand=avene&brand=olay'), { view: 'products', brand: '' });
  assert.deepEqual(brandRoute('#not-a-page'), { view: 'overview', brand: '' });
  assert.deepEqual(brandRoute('#products?brand=' + 'a'.repeat(161)), { view: 'products', brand: '' });
});

test('logo lookup accepts only local image paths and joins exact aliases', () => {
  const logos = parseBrandLogos({ 'AVENE': { src: 'brand-logos/avene.svg', sourceUrl: 'https://example.com' }, 'Unknown': { src: 'https://example.com/logo.svg' }, 'Q+A': { src: '../logo.png' }, 'Dove': { src: 'brand-logos/../../secret.svg' }, 'The Ordinary': { src: 'brand-logos/the-ordinary.webp' } });
  assert.equal(logos.size, 2);
  assert.deepEqual(logos.get(brandKey('雅漾')), { src: '/brand-logos/avene.svg' });
  assert.ok(!logos.has('unknown'));
  assert.equal(parseBrandLogos(null).size, 0);
  assert.deepEqual(parseBrandLogos({ 'Q+A': { src: 'brand-logos/qa.svg', tone: 'light' } }).get('q-a'), { src: '/brand-logos/qa.svg', tone: 'light' });
});

test('unavailable or invalid logo manifests quietly fall back to brand text', async () => {
  for (const fetchImpl of [async () => new Response('missing', { status: 404 }), async () => new Response('invalid json'), async () => { throw new Error('offline'); }]) {
    assert.equal((await loadBrandLogos({ fetchImpl })).size, 0);
  }
  let requested;
  const logos = await loadBrandLogos({ fetchImpl: async path => { requested = path; return new Response(JSON.stringify({ Simple: { src: 'brand-logos/simple.png' } })); } });
  assert.equal(requested, '/brand-logos.json');
  assert.equal(logos.size, 1);
});


test('samples section has a refreshable route independent from brand filtering', () => {
  assert.deepEqual(brandRoute('#samples'), {view: 'samples', brand: ''});
  assert.deepEqual(brandRoute('#samples?brand=avene'), {view: 'samples', brand: ''});
});


test('brands sort by total bottles descending, using names only for ties', () => {
  const groups=brandGroups([{brand:'Zulu',quantity:7},{brand:'Alpha',quantity:2},{brand:'Beta',quantity:2},{brand:'Zulu',quantity:2}]);
  assert.deepEqual(groups.map(r=>[r.name,r.quantity]),[['Zulu',9],['Alpha',2],['Beta',2]]);
});
test('brand routes are independent and upgrade links from before the full-only section', () => {
  assert.deepEqual(brandRoute('#brand?brand=innisfree'),{view:'brand',brand:'innisfree'});
  assert.deepEqual(brandRoute('#products?brand=innisfree'),{view:'brand',brand:'innisfree'});
  assert.deepEqual(brandRoute('#brand'),{view:'overview',brand:''});
});
