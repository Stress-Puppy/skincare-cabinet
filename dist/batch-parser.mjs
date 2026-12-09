import { parseProductText } from './parser.mjs';

export const MAX_BATCH_RECORDS = 100;
export const MAX_BATCH_BYTES = 1024 * 1024;
const normalizeKey = value => String(value).replace(/[\s_\-＊*`]/g, '').toLowerCase();
const LIST_KEYS = new Set(['products', 'items', '产品列表', '护肤品列表']);
const NAME_KEYS = new Set(['name', 'productname', 'product', 'title', '名称', '产品', '产品名', '产品名称', '护肤品名称', '品名']);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const cleanLabel = text => text.trim().replace(/^(?:[-+*•]\s+|\d+[.)、]\s+|#{1,6}\s+)/, '').replace(/\*\*|__|`/g, '').trim();

// GPT objects are often copied back-to-back. Split only at complete top-level
// boundaries; braces and escaped quotes inside string values are ordinary text.
function readJSONSequence(source) {
  const values = [];
  let start = -1, inString = false, escaped = false;
  const stack = [];
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (start < 0) {
      if (/\s/.test(char)) continue;
      if (char !== '{' && char !== '[') throw new Error('Invalid JSON boundary');
      start = i; stack.push(char); continue;
    }
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{' || char === '[') stack.push(char);
    else if (char === '}' || char === ']') {
      if (stack.pop() !== (char === '}' ? '{' : '[')) throw new Error('Invalid JSON brackets');
      if (!stack.length) {
        values.push(JSON.parse(source.slice(start, i + 1)));
        if (values.length > MAX_BATCH_RECORDS) throw new Error('Too many JSON values');
        start = -1;
      }
    }
  }
  if (start >= 0 || !values.length) throw new Error('Incomplete JSON');
  return values;
}

function hasNameLabel(line) {
  const clean = cleanLabel(line);
  const labeled = /^([^:：]{1,80})[:：]/.exec(clean);
  if (labeled && NAME_KEYS.has(normalizeKey(labeled[1]))) return true;
  if (line.includes('|')) {
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|');
    return cells.length === 2 && NAME_KEYS.has(normalizeKey(cleanLabel(cells[0])));
  }
  return false;
}

function splitLabelledText(text) {
  const chunks = [];
  let lines = [], hasName = false;
  const flush = () => {
    const source = lines.join('\n').trim();
    if (source) chunks.push(source);
    lines = []; hasName = false;
  };
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*-{3,}\s*$/.test(line)) { flush(); continue; }
    const name = hasNameLabel(line);
    if (name && hasName) flush();
    lines.push(line);
    if (name) hasName = true;
  }
  flush();
  return chunks;
}

/** Parse a reviewable batch without fetching images, adding defaults or writing records.
 * Global warnings mean the whole input was rejected; per-item warnings require review.
 */
export function parseBatchProductText(input) {
  const fail = message => ({ items: [], warnings: [message] });
  if (typeof input !== 'string' || !input.trim()) return fail('先粘贴多件产品的资料，或上传 TXT、MD、JSON 文件。');
  if (new TextEncoder().encode(input).byteLength > MAX_BATCH_BYTES) return fail('资料超过 1 MB，请分批导入。');
  const sources = [];
  const append = source => {
    sources.push(source);
    if (sources.length > MAX_BATCH_RECORDS) throw new Error('一次最多导入 100 条产品记录，请分批整理。');
  };
  function jsonSources(source) {
    let documents;
    try { documents = readJSONSequence(source); } catch { throw new Error('JSON 格式不完整，请检查每个产品的引号、逗号和括号；本次未提取任何记录。'); }
    for (const document of documents) appendJSONDocument(document);
  }
  function appendJSONDocument(document) {
    let data = document;
    if (isObject(data) && data.format === 'skincare-backup') throw new Error('这是网站备份，请使用“数据与备份”中的“导入备份”。');
    if (isObject(data)) {
      const lists = Object.entries(data).filter(([key]) => LIST_KEYS.has(normalizeKey(key)));
      if (lists.length > 1) throw new Error('同一对象包含多个产品列表，请整理成一个 JSON 数组。');
      if (lists.length === 1) {
        if (!Array.isArray(lists[0][1])) throw new Error('产品列表应为 JSON 数组。');
        data = lists[0][1];
      }
    }
    const items = Array.isArray(data) ? data : [data];
    if (!items.length) throw new Error('产品列表是空的，请加入产品资料后再导入。');
    for (const item of items) {
      if (!isObject(item)) throw new Error('产品列表中的每一项都应是产品 JSON 对象；本次未提取任何记录。');
      if (item.format === 'skincare-backup') throw new Error('这是网站备份，请使用“数据与备份”中的“导入备份”。');
      if (Object.keys(item).some(key => LIST_KEYS.has(normalizeKey(key)))) throw new Error('产品列表不能继续嵌套，请将每件产品平铺为一个 JSON 对象。');
      append(JSON.stringify(item));
    }
  }
  function readSource(source, forceJSON = false) {
    const text = source.trim();
    if (forceJSON || /^[\[{]/.test(text)) jsonSources(text);
    else for (const block of splitLabelledText(text)) append(block);
  }
  try {
    const text = input.trim().replace(/^\uFEFF/, '');
    if (text.includes('```')) {
      const fences = [...text.matchAll(/^\s*```([^\r\n`]*)\r?\n([\s\S]*?)^\s*```[ \t]*$/gm)];
      const outside = text.replace(/^\s*```([^\r\n`]*)\r?\n([\s\S]*?)^\s*```[ \t]*$/gm, '');
      if (!fences.length || outside.includes('```')) throw new Error('代码块未完整闭合，请检查全部产品的代码块；本次未提取任何记录。');
      if (/^\s*[\[{]/m.test(outside)) throw new Error('检测到代码块外还有 JSON，请把全部产品放进完整的 JSON 代码块中。');
      for (const [, language, body] of fences) {
        if (language.trim() && !/^(json|text|txt|markdown|md)$/i.test(language.trim())) throw new Error('请使用 JSON 或文字代码块整理产品资料。');
        readSource(body, /^json$/i.test(language.trim()));
      }
    } else readSource(text);
    if (!sources.length) return fail('没有找到产品资料，请使用 JSON 数组，或用 --- 分隔每件产品的字段。');
    const items = sources.map(source => {
      const parsed = parseProductText(source);
      if (!parsed.values.name) parsed.warnings.push('缺少产品名称，请核对后补充。');
      return parsed;
    });
    return { items, warnings: [] };
  } catch (error) { return fail(error.message); }
}
