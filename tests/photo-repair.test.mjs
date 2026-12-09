import test from 'node:test';
import assert from 'node:assert/strict';
import { findPhotoRepairs } from '../dist/photo-repair.mjs';

test('only missing photos with one matching product and specification are filled', () => {
  const product = { name: 'Test Serum', brand: 'Brand', volume: '10 mL', packSize: 'sample' };
  const candidate = { ...product, photoPath: '/product-images/15.png' };
  assert.equal(findPhotoRepairs([product], [candidate]).length, 1);
  assert.equal(findPhotoRepairs([{ ...product, name: 'Test  Serum', volume: '10ml' }], [candidate]).length, 1);
  for (const changed of [
    { photo: new Blob(['existing']) }, { originalPhoto: new Blob(['original']) },
    { volume: '30 mL' }, { brand: 'Other' }, { name: 'Different Serum' }, { packSize: 'full' },
  ]) assert.equal(findPhotoRepairs([{ ...product, ...changed }], [candidate]).length, 0);
  assert.equal(findPhotoRepairs([product], [candidate, candidate]).length, 0);
  assert.equal(findPhotoRepairs([{ ...product, quantity: 4, expiryDate: '2029-06' }], [candidate]).length, 1);
});
