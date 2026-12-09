import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPreparedBatch, preparedBatchKey, withoutPreparedBatch } from '../dist/prepared-batches.mjs';

const link = 'http://127.0.0.1:4173/?batch=example#products';
const base = '/prepared-batches/example/';
const image = new Blob([new Uint8Array([137, 80, 78, 71, 0, 255, 20])], { type: 'image/png' });
function fixture(records, images, files = {}) {
  const calls = [];
  return {
    calls,
    async fetchImpl(path, options) {
      calls.push({ path, options });
      if (path === base + 'products.json') return new Response(JSON.stringify(records));
      if (path === base + 'images.json') return new Response(JSON.stringify(images));
      const file = files[path.slice(base.length)];
      return file instanceof Blob ? new Response(file) : new Response('missing', { status: 404 });
    },
  };
}

test('only the single allowlisted key loads; normal and unknown links have no effects', async () => {
  for (const href of ['http://127.0.0.1:4173/#products', link.replace('example', '../x'), link.replace('example', 'https://example.com'), link.replace('#products', '&batch=example#products')]) {
    assert.equal(preparedBatchKey(href), null);
    assert.equal(await loadPreparedBatch(href, { fetchImpl() { assert.fail('unexpected request'); } }), null);
  }
  assert.equal(preparedBatchKey(link), 'example');
});

test('drafts preserve photo bytes and remote provenance while fetching only local images', async () => {
  const record = { name: '小样', volume: '3 mL', quantity: 2, packSize: 'sample', imageUrl: 'https://example.com/product.png', imageSource: 'https://example.com/product' };
  const f = fixture([record, { name: '正装', volume: '50 mL' }], { '1': 'images/01.png', '2': 'images/02.png' }, { 'images/01.png': image, 'images/02.png': image });
  const prepared = await loadPreparedBatch(link, f);
  assert.equal(prepared.result.items[0].values.quantity, 2);
  assert.equal(prepared.result.items[0].values.imageUrl, record.imageUrl);
  assert.equal(prepared.result.items[0].values.imageSource, record.imageSource);
  assert.deepEqual(await prepared.photos[0].arrayBuffer(), await image.arrayBuffer());
  assert.equal(prepared.failedImages, 0);
  assert.equal(f.calls.length, 4);
  assert.ok(f.calls.every(({ path, options }) => path.startsWith(base) && options.redirect === 'error'));
});

test('a missing image preserves the entire review batch and warns without remote fallback requests', async () => {
  const f = fixture([{ name: 'A', imageUrl: 'https://example.com/a.jpg' }, { name: 'B' }, { name: 'C' }], { '1': 'images/missing.jpg', '2': 'images/ok.png' }, { 'images/ok.png': image });
  const result = await loadPreparedBatch(link, f);
  assert.equal(result.result.items.length, 3);
  assert.equal(result.failedImages, 2);
  assert.equal(result.photos[0], null);
  assert.ok(result.photos[1] instanceof Blob);
  assert.equal(result.photos[2], null);
  assert.ok(result.result.items[0].warnings[0].includes('卡通图'));
  assert.ok(f.calls.every(({ path }) => path.startsWith(base)));
});

test('invalid array or manifest fails before any photos are requested', async () => {
  const cases = [
    [{ products: [{ name: 'A' }] }, {}],
    [[{ name: 'A' }, null], {}],
    [[{ name: 'A' }], []],
    [[{ name: 'A' }], { '0': 'images/a.png' }],
    [[{ name: 'A' }], { '2': 'images/a.png' }],
    [[{ name: 'A' }], { '1': '../a.png' }],
    [[{ name: 'A' }], { '1': 'images/../../a.png' }],
    [[{ name: 'A' }], { '1': 'https://example.com/a.png' }],
    [[{ name: 'A' }], { '1': 'images/%2e%2e/a.png' }],
  ];
  for (const [records, manifest] of cases) {
    const f = fixture(records, manifest);
    await assert.rejects(loadPreparedBatch(link, f));
    assert.equal(f.calls.length, 2);
  }
});

test('HTTP or malformed JSON errors reject the load and never produce drafts', async () => {
  for (const response of [new Response('missing', { status: 404 }), new Response('[{"name":')]) {
    await assert.rejects(loadPreparedBatch(link, { fetchImpl: async () => response.clone() }));
  }
});

test('consuming the link retains other query parameters and the chosen view', () => {
  assert.equal(withoutPreparedBatch('http://127.0.0.1:4173/?from=chat&batch=example&keep=yes#products'), '/?from=chat&keep=yes#products');
  assert.equal(withoutPreparedBatch(link), '/#products');
});
