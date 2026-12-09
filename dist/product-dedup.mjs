import { productIdentity } from './product-identity.mjs';
import { parseQuantity } from './quantity.mjs';
import { isValidIconId } from './icon-picker.mjs';
import { parseIconColor } from './icon-colors.mjs';

const isMissing = value => value == null || typeof value === 'string' && !value.trim();
const hasPhoto = value => typeof Blob !== 'undefined' && value instanceof Blob;
const copyableText = ['name', 'brand', 'category', 'volume', 'status', 'expiryDate', 'openedDate', 'precautions', 'usage', 'notes', 'source'];
function quantity(product) {
  const value = parseQuantity(product?.quantity);
  if (value === null) throw new Error('数量请填写 1–9999 的整数。');
  return value;
}

/** Identify collisions without deciding whether repeated input is new stock. */
export function planProductEntries(incomingProducts, existingProducts) {
  const existingByKey = new Map();
  for (const product of existingProducts) {
    const key = productIdentity(product);
    if (key && !existingByKey.has(key)) existingByKey.set(key, product);
  }
  const entries = [], groups = [], groupsByKey = new Map();
  incomingProducts.forEach((product, index) => {
    const key = productIdentity(product);
    if (!key) throw new Error(`第 ${index + 1} 条缺少产品名称。`);
    const incomingQuantity = quantity(product);
    let groupIndex = groupsByKey.get(key), match;
    if (groupIndex === undefined) {
      const existing = existingByKey.get(key);
      groupIndex = groups.length;
      groupsByKey.set(key, groupIndex);
      groups.push({ key, base: existing || product, existing: Boolean(existing), firstIndex: index, entryIndices: [] });
      quantity(groups[groupIndex].base);
      match = existing ? 'existing' : 'new';
    } else match = groups[groupIndex].existing ? 'existing' : 'batch';
    const entry = { index, product, groupIndex, match, incomingQuantity };
    groups[groupIndex].entryIndices.push(index);
    entries.push(entry);
  });
  const existingCount = groups.filter(group => group.existing).length;
  return { entries, collisions: entries.filter(entry => entry.match !== 'new'), groups, newCount: groups.length - existingCount, existingCount };
}

function decision(choices, index) {
  const value = choices instanceof Map ? choices.get(index) : choices?.[index];
  if (value !== 'add' && value !== 'keep') throw new Error(`请确认第 ${index + 1} 条是新增库存还是重复录入。`);
  return value;
}
function addQuantity(current, incoming) {
  const total = current + incoming;
  if (total > 9999) throw new Error('合并后的数量超过 9999，请调整数量后再保存。');
  return total;
}

/** Quantities for the next dialog, including earlier decisions in this group. */
export function collisionQuantities(plan, entryIndex, choices = {}) {
  const target = plan.entries[entryIndex];
  if (!target || target.match === 'new') throw new Error('该记录不需要重复录入确认。');
  const group = plan.groups[target.groupIndex];
  let existingQuantity = quantity(group.base);
  for (const index of group.entryIndices) {
    if (index >= entryIndex) break;
    const entry = plan.entries[index];
    if (entry.match === 'new') continue;
    if (decision(choices, index) === 'add') existingQuantity = addQuantity(existingQuantity, entry.incomingQuantity);
  }
  return { existingQuantity, incomingQuantity: target.incomingQuantity };
}

/** Only enrich missing values. Images and provenance always travel together. */
function fillMissing(base, incoming) {
  const result = { ...base };
  for (const key of copyableText) {
    if (isMissing(result[key]) && typeof incoming[key] === 'string' && incoming[key].trim()) result[key] = incoming[key];
  }
  if (result.paoMonths == null && Number.isInteger(incoming.paoMonths) && incoming.paoMonths >= 1 && incoming.paoMonths <= 60) result.paoMonths = incoming.paoMonths;
  if (!isValidIconId(result.iconId) && isValidIconId(incoming.iconId)) result.iconId = incoming.iconId;
  const incomingColor = parseIconColor(incoming.iconColor);
  if (isMissing(result.iconColor) && incomingColor) result.iconColor = incomingColor;
  if (isMissing(result.packSize) && ['sample', 'full'].includes(incoming.packSize)) result.packSize = incoming.packSize;
  if (result.cost == null && incoming.cost != null) result.cost = incoming.cost;
  if (isMissing(result.currency) && !isMissing(incoming.currency)) result.currency = incoming.currency;
  if ((result.cost ?? 0) === 0 && isMissing(result.giftSource) && !isMissing(incoming.giftSource)) result.giftSource = incoming.giftSource;
  if (!hasPhoto(result.photo) && hasPhoto(incoming.photo)) {
    result.photo = incoming.photo;
    result.originalPhoto = hasPhoto(incoming.originalPhoto) ? incoming.originalPhoto : null;
    result.imageUrl = incoming.imageUrl || '';
    result.imageSource = incoming.imageSource || '';
    result.retryImageUrl = incoming.retryImageUrl || '';
    result.retryImageSource = incoming.retryImageSource || '';
    result.imageProcessing = incoming.imageProcessing || '';
    result.imageMatchNote = incoming.imageMatchNote || '';
  }
  if (!hasPhoto(result.photo) && isMissing(result.imageUrl) && !isMissing(incoming.imageUrl)) { result.imageUrl = incoming.imageUrl; result.imageSource = incoming.imageSource || ''; }
  return result;
}

/** Resolve every collision explicitly and return only the affected groups.
 * Existing unrelated records and historical duplicates are never removed.
 */
export function resolveProductEntries(plan, choices = {}) {
  const products = plan.groups.map(group => ({ ...group.base, quantity: quantity(group.base) }));
  for (const entry of plan.entries) {
    if (entry.match === 'new') continue;
    const selected = decision(choices, entry.index);
    const base = products[entry.groupIndex];
    const count = selected === 'add' ? addQuantity(base.quantity, entry.incomingQuantity) : base.quantity;
    products[entry.groupIndex] = { ...fillMissing(base, entry.product), quantity: count };
  }
  return { products, newCount: plan.newCount, existingCount: plan.existingCount };
}
