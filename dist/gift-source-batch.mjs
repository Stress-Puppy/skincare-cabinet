import { parseCost, parseGiftSource } from './cost.mjs';

const sources = new Set(['friend', 'promotion', 'unknown']);
const identityFields = ['name', 'brand', 'volume', 'quantity', 'status'];
const defaults = { quantity: 1 };
const conflictMessage = '有产品已删除或关键信息发生变化，本次未更新任何来源。请重新读取后核对。';
const validId = value => typeof value === 'string' && value.trim().length > 0
  && value.length <= 100 && !/[\u0000-\u001f\u007f]/.test(value);

/** Bulk changes only fill an unset source. Existing choices use the single-product editor. */
export const canSetGiftSource = product => !!product && parseCost(product.cost) === 0 && parseGiftSource(product.giftSource) === '';

/** Validate selections before opening a transaction and snapshot comparison fields. */
export function validateGiftSourceBatch(expectedProducts, giftSource) {
  if (!sources.has(giftSource)) throw new Error('请选择 🎁、🛍️ 或 ❓ 获得来源。');
  if (!Array.isArray(expectedProducts) || !expectedProducts.length) throw new Error('请先选择需要设置来源的零成本产品。');
  const ids = new Set();
  return expectedProducts.map(product => {
    if (!product || !validId(product.id) || ids.has(product.id)) throw new Error('所选产品编号无效或重复，请重新读取后核对。');
    ids.add(product.id);
    if (parseCost(product.cost) !== 0) throw new Error('只有成本为 0 的产品可以设置获得来源，请重新读取后核对。');
    if (!canSetGiftSource(product)) throw new Error('已标记来源的产品请在单个产品档案中修改。');
    return { ...product };
  });
}

/** Fill an unset source on the latest record.
 * Call inside the same transaction that reads and writes the stored record.
 */
export function giftSourceUpdate(current, expected, giftSource, nowISO) {
  if (!sources.has(giftSource)) throw new Error('请选择 🎁、🛍️ 或 ❓ 获得来源。');
  if (!current || !expected || current.id !== expected.id || !canSetGiftSource(current) || !canSetGiftSource(expected)
      || (current.giftSource ?? '') !== (expected.giftSource ?? '')
      || identityFields.some(field => (current[field] ?? defaults[field] ?? '') !== (expected[field] ?? defaults[field] ?? ''))) {
    throw new Error(conflictMessage);
  }
  return { ...current, giftSource, updatedAt: nowISO };
}
