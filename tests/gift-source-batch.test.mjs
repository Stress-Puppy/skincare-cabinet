import test from 'node:test';
import assert from 'node:assert/strict';
import { validateGiftSourceBatch, giftSourceUpdate, canSetGiftSource } from '../dist/gift-source-batch.mjs';

const now = '2030-01-01T05:00:00.000Z';
const product = (extra = {}) => ({ id: 'p1', name: 'My serum', brand: 'Brand', volume: '30 mL', quantity: 2, status: 'unopened', cost: 0, currency: 'AUD', giftSource: '', updatedAt: '2026-01-01', ...extra });

test('batch validation accepts only nonempty unique record IDs and the three explicit sources', () => {
  for (const source of ['friend', 'promotion', 'unknown']) assert.equal(validateGiftSourceBatch([product()], source).length, 1);
  for (const source of ['', null, undefined, '🎁', 'other', 'FRIEND']) assert.throws(() => validateGiftSourceBatch([product()], source), /来源/);
  for (const records of [[], null, {}, [null], [product(), product()], [product({ id: '' })], [product({ id: ' ' })], [product({ id: 1 })], [product({ id: 'x'.repeat(101) })], [product({ id: 'bad\nID' })]]) {
    assert.throws(() => validateGiftSourceBatch(records, 'friend'));
  }
  for (const cost of [1, -1, 'invalid', Infinity, {}]) assert.throws(() => validateGiftSourceBatch([product({ cost })], 'friend'), /成本为 0/);
  for (const cost of [undefined, null, '', 0, '0.00']) assert.equal(validateGiftSourceBatch([product({ cost })], 'friend').length, 1);
});

test('selection snapshots cannot be changed by callers while the database opens', () => {
  const expected = product();
  const snapshots = validateGiftSourceBatch([expected], 'friend');
  expected.name = 'edited after submission'; expected.giftSource = 'promotion';
  assert.notEqual(snapshots[0], expected);
  assert.equal(snapshots[0].name, 'My serum'); assert.equal(snapshots[0].giftSource, '');
});

test('latest notes, pictures, icon, quantities, dates and source-update markers survive', () => {
  const expected = product(), photo = new Blob(['new photo']), originalPhoto = new Blob(['new original']);
  const current = { ...expected, notes: 'concurrent note', source: 'concurrent source', photo, originalPhoto,
    iconId: 'B3', iconColor: '#abc123', category: '精华', packSize: 'sample', expiryDate: '2030-01', openedDate: '', paoMonths: 12,
    currency: 'CNY', appliedSourceUpdates: ['existing-marker'], unknownField: { retain: true }, updatedAt: '2030-01-01T04:59:00Z' };
  const before = { ...current };
  const updated = giftSourceUpdate(current, expected, 'promotion', now);
  assert.deepEqual(updated, { ...current, giftSource: 'promotion', updatedAt: now });
  for (const field of ['photo', 'originalPhoto', 'appliedSourceUpdates', 'unknownField']) assert.equal(updated[field], current[field]);
  assert.deepEqual(current, before); assert.equal(expected.giftSource, '');
});

test('legacy missing fields are compared with displayed defaults without being written back', () => {
  const current = { id: 'legacy', name: 'Legacy product' };
  const expected = { ...current, quantity: 1, cost: 0, currency: 'AUD', giftSource: '' };
  assert.deepEqual(giftSourceUpdate(current, expected, 'unknown', now), { ...current, giftSource: 'unknown', updatedAt: now });
});

test('marked products are excluded from bulk selection and cannot be overwritten even with the same source', () => {
  for (const giftSource of ['friend', 'promotion', 'unknown', '🎁', '🛍️', '❓', 'invalid']) {
    const current = product({ giftSource });
    assert.equal(canSetGiftSource(current), false);
    assert.throws(() => validateGiftSourceBatch([product({ id: 'blank' }), current], 'friend'), /单个产品档案/);
    assert.throws(() => giftSourceUpdate(current, { ...current }, 'friend', now), /重新读取后核对/);
    assert.equal(current.giftSource, giftSource);
    assert.equal(current.updatedAt, '2026-01-01');
  }
  for (const giftSource of ['', undefined, null, '未标注']) assert.equal(canSetGiftSource(product({ giftSource })), true);
  assert.equal(canSetGiftSource(product({ cost: 1 })), false);
});

test('deleted, newly paid, source-changed or identity-changed records require a fresh review', () => {
  const expected = product();
  for (const current of [null, undefined, product({ id: 'other' }), product({ cost: 1 }), product({ cost: 'invalid' }),
    product({ giftSource: 'friend' }), product({ name: 'Other serum' }), product({ brand: 'Other Brand' }),
    product({ volume: '50 mL' }), product({ quantity: 3 }), product({ status: 'opened' })]) {
    assert.throws(() => giftSourceUpdate(current, expected, 'promotion', now), /重新读取后核对/);
  }
});
