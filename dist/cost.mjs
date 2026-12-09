/** Parse a non-negative amount without rounding away supplied decimal places. */
export function parseCost(value) {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  const text = String(value).trim();
  if (!text) return 0;
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text)) return null;
  const [whole = '0', fractional = ''] = text.split('.');
  const cents = BigInt(whole || '0') * 100n + BigInt(fractional.padEnd(2, '0'));
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  const amount = Number(text);
  // Keep both the stored Number and the displayed two decimals faithful to input.
  const canonical = `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
  if (!Number.isFinite(amount) || amount.toFixed(2) !== canonical) return null;
  return amount;
}

/** Only AUD and CNY are supported. Missing currency defaults to AUD. */
export function parseCurrency(value) {
  if (value === null || value === undefined || value === '') return 'AUD';
  if (typeof value !== 'string') return null;
  const text = value.trim().toLowerCase();
  if (!text) return 'AUD';
  if (['aud', '澳元', '澳币', '澳幣', '澳大利亚元', 'australian dollar', 'australian dollars'].includes(text)) return 'AUD';
  if (['cny', 'rmb', '人民币', '人民幣', 'chinese yuan', 'yuan'].includes(text)) return 'CNY';
  return null;
}

/** Optional origin for zero-cost products; never infer a gift from the amount. */
export function parseGiftSource(value) {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string') return null;
  const text = value.trim().toLowerCase();
  if (['', '未标注', '未注明'].includes(text)) return '';
  if (['friend', '朋友赠送', '朋友送的', '朋友送', '🎁'].includes(text)) return 'friend';
  if (['promotion', '促销赠品', '促销赠送', '促销送的', '促销送', '🛍️', '🛍'].includes(text)) return 'promotion';
  if (['unknown', 'forgotten', '忘记来源', '忘记了', '忘记', '不记得', '来源不明', '来源未知', '❓', '?'].includes(text)) return 'unknown';
  return null;
}

/** Legacy products without cost fields display as AUD 0.00. */
export function formatCost(product) {
  const amount = parseCost(product?.cost) ?? 0;
  const currency = parseCurrency(product?.currency) ?? 'AUD';
  return `${currency} ${amount.toFixed(2)}`;
}

/** Compare using the fixed rate 1 AUD = 4.5 CNY, without changing stored amounts. */
export function compareProductPrice(a, b) {
  const units = product => {
    const amount = parseCost(product?.cost) ?? 0;
    const cents = BigInt(amount.toFixed(2).replace('.', ''));
    // Half-CNY-cent units keep even AUD 0.01 (= CNY 0.045) exact.
    return cents * (parseCurrency(product?.currency) === 'CNY' ? 2n : 9n);
  };
  const left = units(a), right = units(b);
  return left < right ? -1 : left > right ? 1 : 0;
}
