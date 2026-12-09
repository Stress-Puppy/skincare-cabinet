export function parseQuantity(value) {
  if (value === undefined || value === null || value === '') return 1;
  if (!['number', 'string'].includes(typeof value) || !/^\d+$/.test(String(value).trim())) return null;
  const quantity = Number(value);
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= 9999 ? quantity : null;
}
export const productQuantity = product => parseQuantity(product?.quantity) ?? 1;
export const totalQuantity = products => products.reduce((sum, product) => sum + productQuantity(product), 0);
