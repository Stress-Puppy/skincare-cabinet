import { parseCost, parseCurrency, parseGiftSource } from './cost.mjs';
import { normalizeImageUrl } from './product-image.mjs';
import { parseQuantity } from './quantity.mjs';
import { parsePackSize } from './pack-size.mjs';
import { parseCategory } from './categories.mjs';

const FIELD_ALIASES = {
  name: ['name', 'productName', 'product', 'title', '名称', '产品', '产品名', '产品名称', '护肤品名称', '品名'],
  brand: ['brand', '品牌', '产品品牌'],
  category: ['category', 'type', '类别', '分类', '品类', '产品类别', '产品类型'],
  expiryDate: ['expiryDate', 'expirationDate', 'expiry', 'expires', 'expiresAt', 'exp', '到期日', '到期日期', '有效期', '有效日期', '有效期至', '保质期至', '限用日期', '过期时间', '过期日期'],
  openedDate: ['openedDate', 'openingDate', 'openedAt', 'dateOpened', '开封日', '开封日期', '开封时间'],
  paoMonths: ['paoMonths', 'pao', 'periodAfterOpening', '开封后期限', '开封后使用期限', '开封后保质期', '开封后有效期', '开封保质期', '开封后月数'],
  status: ['status', '状态', '使用状态', '开封状态'],
  volume: ['volume', 'size', 'capacity', '容量', '规格', '净含量'],
  packSize: ['packSize', 'packageSize', 'sampleType', '包装规格', '包装类型', '小样或正装', '小样/正装', '规格类型'],
  quantity: ['quantity', 'count', 'qty', '数量', '件数', '瓶数', '库存数量'],
  cost: ['cost', 'price', 'purchasePrice', 'amount', '成本', '金额', '价格', '购买价格', '购买金额', '实付', '实付金额'],
  currency: ['currency', 'currencyCode', '币种', '货币', '货币单位', '成本币种'],
  giftSource: ['giftSource', '赠品来源', '零成本来源', '礼物来源', '来源类型'],
  imageUrl: ['imageUrl', 'photoUrl', 'pictureUrl', '图片链接', '图片地址', '图片直链', '产品图片链接', '产品图链接'],
  imageSource: ['imageSource', 'imageSourceUrl', 'photoSource', '图片来源', '图片来源链接', '图片来源页面', '产品图来源'],
  precautions: ['precautions', 'cautions', 'warnings', '注意事项', '使用注意事项', '使用注意', '注意', '禁忌', '特别提醒'],
  usage: ['usage', 'directions', 'howToUse', '使用方法', '用法', '使用方式', '使用步骤'],
  notes: ['notes', 'note', '备注', '补充说明', '其他说明'],
  source: ['source', 'sourceUrl', '资料来源', '信息来源', '来源', '来源链接'],
};

const normalizeKey = key => String(key).replace(/[\s_\-＊*`]/g, '').toLowerCase();
const ALIASES = new Map(Object.entries(FIELD_ALIASES).flatMap(([field, aliases]) => aliases.map(alias => [normalizeKey(alias), field])));
const MULTILINE = new Set(['precautions', 'usage', 'notes', 'source']);
const EMPTY_VALUES = /^(?:未知|不详|未提供|未识别|待确认|待补充|不确定|无|暂无|未开封|unknown|null|none|n\/?a|—|-)$/i;
const STATUSES = new Map([
  ['unopened', 'unopened'], ['未开封', 'unopened'], ['未拆封', 'unopened'], ['囤货', 'unopened'],
  ['opened', 'opened'], ['open', 'opened'], ['已开封', 'opened'], ['使用中', 'opened'], ['在用', 'opened'],
  ['finished', 'finished'], ['empty', 'finished'], ['已用完', 'finished'], ['用完', 'finished'], ['空瓶', 'finished'], ['已空瓶', 'finished'],
]);

/** Normalize a supplied calendar date while preserving month-only precision. */
export function normalizeDate(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const numeric = /^(\d{4})([-/.])(\d{1,2})(?:\2(\d{1,2}))?$/.exec(text);
  const chinese = /^(\d{4})年\s*(\d{1,2})月(?:\s*(\d{1,2})日)?$/.exec(text);
  if (!numeric && !chinese) return null;
  const [year, month, day] = numeric ? [numeric[1], numeric[3], numeric[4]] : chinese.slice(1);
  const y = Number(year), m = Number(month), d = day === undefined ? null : Number(day);
  if (y < 1 || m < 1 || m > 12) return null;
  const yearMonth = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
  if (d === null) return yearMonth;
  if (d < 1 || d > 31) return null;
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(y, m - 1, d);
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${yearMonth}-${String(d).padStart(2, '0')}`;
}

function cleanLabel(text) {
  return text.trim().replace(/^\s*(?:[-+*•]\s+|\d+[.)、]\s+|#{1,6}\s+)/, '').replace(/\*\*|__|`/g, '').trim();
}

/** Parse one product from supplied text. No fetching, inference, or generated advice. */
export function parseProductText(input) {
  const values = {};
  const warnings = [];
  const addWarning = text => { if (!warnings.includes(text)) warnings.push(text); };
  const result = () => ({ values, recognized: Object.keys(values), warnings });
  if (typeof input !== 'string' || !input.trim()) return result();
  if (input.length > 200000) {
    addWarning('文字过长，请只粘贴一件护肤品的资料。');
    return result();
  }

  function put(field, raw) {
    if (field === 'packSize') {
      const size = parsePackSize(raw);
      if (size !== null) values.packSize = size;
      else addWarning('包装规格请选择小样或正装，也可以先不标记。');
      return;
    }
    if (field === 'giftSource') {
      const giftSource = parseGiftSource(raw);
      if (giftSource !== null) values.giftSource = giftSource;
      else addWarning('赠品来源无法识别，请选择 🎁 / 🛍️ / ❓，也可以留空。');
      return;
    }
    if (raw === null || raw === undefined || raw === '') return;
    if (Array.isArray(raw) && MULTILINE.has(field) && raw.every(item => typeof item === 'string')) raw = raw.join('\n');
    if (typeof raw !== 'string' && typeof raw !== 'number') {
      addWarning(`“${FIELD_ALIASES[field].find(alias => /[\u4e00-\u9fff]/.test(alias))}”的内容格式无法识别，请手动确认。`);
      return;
    }
    const text = String(raw).trim();
    if (!text || (field !== 'status' && EMPTY_VALUES.test(text))) return;
    if (field === 'imageUrl' || field === 'imageSource') {
      if (/^(?:待核对|未找到|未找到合适图片|不可用)$/.test(text)) return;
      const url = normalizeImageUrl(raw);
      if (url) values[field] = url;
      else addWarning(`${field === 'imageUrl' ? '图片链接' : '图片来源'}需填写完整的 http:// 或 https:// 链接，请核对后重试。`);
    } else if (field === 'expiryDate' || field === 'openedDate') {
      const date = normalizeDate(text);
      if (date) values[field] = date;
      else addWarning(`${field === 'expiryDate' ? '到期日期' : '开封日期'}“${text}”不是有效日期，请填写年月（如 2028-08）或年月日（如 2028-08-15）。`);
    } else if (field === 'paoMonths') {
      const match = /^(\d+)\s*(?:m|个月|個月|月|months?)?$/i.exec(text);
      const months = match ? Number(match[1]) : NaN;
      if (Number.isInteger(months) && months >= 1 && months <= 60) values[field] = months;
      else addWarning(`开封后期限“${text}”无法识别，请填写 1–60 个月。`);
    } else if (field === 'quantity') {
      const quantity = parseQuantity(raw);
      if (quantity !== null) values.quantity = quantity;
      else addWarning('数量请填写 1–9999 的整数。');
    } else if (field === 'cost') {
      const amount = parseCost(raw);
      if (amount !== null) values.cost = amount;
      else addWarning(`成本“${text}”无法识别，请填写非负金额（最多两位小数），并在币种字段选择 AUD 或 CNY。`);
    } else if (field === 'currency') {
      const currency = parseCurrency(raw);
      if (currency) values.currency = currency;
      else addWarning(`币种“${text}”不受支持，请选择 AUD（澳元）或 CNY（人民币）。`);
    } else if (field === 'category') {
      const category = parseCategory(text);
      if (category) values[field] = category;
      else addWarning(`分类“${text}”未匹配，请手动选择分类。`);
    } else if (field === 'status') {
      const status = STATUSES.get(text.toLowerCase());
      if (status) values[field] = status;
      else if (!EMPTY_VALUES.test(text)) addWarning(`状态“${text}”未匹配，请手动选择使用状态。`);
    } else {
      values[field] = text;
    }
  }

  const text = input.trim().replace(/^\uFEFF/, '');
  const fence = /```(?:json)?[ \t]*\r?\n([\s\S]*?)```/i.exec(text);
  const candidate = fence ? fence[1].trim() : text;
  if (/^[\[{]/.test(candidate)) {
    let parsed;
    try { parsed = JSON.parse(candidate); } catch {
      addWarning('JSON 格式不完整，请检查引号、逗号和括号，或改为“字段：内容”的文字。');
      return result();
    }
    if (Array.isArray(parsed)) {
      if (parsed.length !== 1) {
        addWarning('这里用于单条录入；多个产品请点击“批量录入”，一起提取并核对。');
        return result();
      }
      parsed = parsed[0];
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      addWarning('请提供一件护肤品的 JSON 对象。');
      return result();
    }
    if (Object.entries(parsed).some(([key, value]) => ['products', 'items', '产品列表', '护肤品列表'].includes(normalizeKey(key)) && Array.isArray(value) && value.some(item => item && typeof item === 'object'))) {
      addWarning('检测到产品列表，请使用“批量录入”；单条录入请只保留一件产品的字段。');
      return result();
    }
    for (const [key, value] of Object.entries(parsed)) {
      const field = ALIASES.get(normalizeKey(key));
      if (field) put(field, value);
    }
    return result();
  }

  let currentField = null;
  let currentLines = [];
  const flush = () => {
    if (currentField) put(currentField, currentLines.join('\n'));
    currentField = null;
    currentLines = [];
  };
  for (const originalLine of text.split(/\r?\n/)) {
    const line = originalLine.trim();
    if (!line || /^```/.test(line)) continue;
    const isHeading = /^#{1,6}\s/.test(line);
    const cleaned = cleanLabel(line);
    // Common two-column Markdown tables; extra or unknown columns are not imported.
    if (line.includes('|')) {
      const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cleanLabel(cell));
      if (cells.length === 2) {
        flush();
        const field = ALIASES.get(normalizeKey(cells[0]));
        if (field) put(field, cells[1].replace(/<br\s*\/?\s*>/gi, '\n'));
        continue;
      }
    }
    const labeled = /^([^:：]{1,80})[:：]\s*(.*)$/.exec(cleaned);
    if (labeled) {
      flush();
      const field = ALIASES.get(normalizeKey(labeled[1]));
      if (field && MULTILINE.has(field)) {
        currentField = field;
        currentLines = labeled[2] ? [labeled[2]] : [];
      } else if (field) put(field, labeled[2]);
      continue;
    }
    if (isHeading || ALIASES.has(normalizeKey(cleaned))) {
      flush();
      const field = ALIASES.get(normalizeKey(cleaned));
      if (field && MULTILINE.has(field)) currentField = field;
      continue;
    }
    if (currentField) currentLines.push(cleaned);
  }
  flush();
  if (!Object.keys(values).length && !warnings.length) addWarning('没有识别到产品字段，请使用“产品名称：…”等标签，或粘贴单个产品的 JSON。');
  return result();
}
