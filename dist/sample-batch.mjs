import {productPackSize} from './pack-size.mjs';

export const canMarkSample = product => !!product && productPackSize(product) !== 'sample';

export function validateSampleBatch(products) {
  if (!Array.isArray(products) || !products.length) throw new Error('请先勾选需要标记为小样的产品。');
  const ids = new Set();
  return products.map(product => {
    if (!product || typeof product.id !== 'string' || !product.id.trim() || product.id.length > 100 || ids.has(product.id) || !canMarkSample(product)) {
      throw new Error('所选产品已标记为小样或编号重复，请重新读取后核对。');
    }
    ids.add(product.id);
    return {...product};
  });
}

export function sampleUpdate(current, expected, nowISO) {
  if (!current || !expected || current.id !== expected.id || !canMarkSample(current) || !canMarkSample(expected)
      || ['name', 'brand', 'volume', 'packSize'].some(key => (current[key] ?? '') !== (expected[key] ?? ''))) {
    throw new Error('有产品已删除或规格发生变化，本次未标记任何产品。请重新读取后核对。');
  }
  return {...current, packSize: 'sample', updatedAt: nowISO};
}
