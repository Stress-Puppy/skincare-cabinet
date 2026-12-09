/** Explicit package format, separate from volume and from the reference photo. */
export function parsePackSize(value) {
  if (value == null || value === '') return '';
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (['', 'unknown', '未标记', '未标注', '未知', '待确认', '待补充'].includes(key)) return '';
  if (['sample', 'mini', 'travelsize', 'travel', '小样', '试用装', '旅行装', '中样'].includes(key)) return 'sample';
  if (['full', 'fullsize', 'regular', '正装'].includes(key)) return 'full';
  return null;
}

export function productPackSize(product) {
  // An explicit selection (including unmarked) always wins over the name.
  if (Object.hasOwn(product, 'packSize')) return parsePackSize(product.packSize) ?? '';
  return suggestPackSize(product);
}

export function suggestPackSize(product) {
  const text = `${product.name || ''} ${product.volume || ''}`;
  if (/小样|试用装|旅行装|\b(?:sample|mini|travel[ -]?size)\b/i.test(text)) return 'sample';
  if (/正装|\bfull[ -]?size\b/i.test(text)) return 'full';
  const capacity = /(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(?:ml|毫升)\b/i.exec(String(product.volume || '').replace(/毫升/g, 'ml'));
  if (capacity && Number(capacity[1]) >= 50) return 'full';
  return '';
}
