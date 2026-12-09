import { parseBatchProductText, MAX_BATCH_BYTES } from './batch-parser.mjs';

const BATCHES = new Set(['example']);
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

export function preparedBatchKey(href) {
  const keys = new URL(href).searchParams.getAll('batch');
  return keys.length === 1 && BATCHES.has(keys[0]) ? keys[0] : null;
}

export function withoutPreparedBatch(href) {
  const url = new URL(href);
  url.searchParams.delete('batch');
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Load review drafts only. No storage writes, remote image requests or pixel edits. */
export async function loadPreparedBatch(href, { fetchImpl = fetch, signal } = {}) {
  const key = preparedBatchKey(href);
  if (!key) return null;
  const base = `/prepared-batches/${key}/`;
  const options = { cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal };
  async function readJSON(path) {
    const response = await fetchImpl(base + path, options);
    if (!response.ok) throw new Error(`本地资料读取失败（HTTP ${response.status}），请稍后重试。`);
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > MAX_BATCH_BYTES) throw new Error('本地资料超过 1 MB，请分批整理。');
    try { return { text, data: JSON.parse(text) }; }
    catch { throw new Error('本地资料的 JSON 格式不完整，尚未导入任何产品。'); }
  }
  const [records, manifest] = await Promise.all([readJSON('products.json'), readJSON('images.json')]);
  if (!Array.isArray(records.data)) throw new Error('本地产品资料应为 JSON 数组。');
  const result = parseBatchProductText(records.text);
  if (result.warnings.length || !result.items.length) throw new Error(result.warnings.join(' ') || '本地产品列表为空。');
  const paths = manifest.data;
  if (!paths || typeof paths !== 'object' || Array.isArray(paths)) throw new Error('本地图片目录格式不正确。');
  for (const [index, path] of Object.entries(paths)) {
    // Manifest keys are 1-based product numbers; files stay in this batch's images/.
    if (!/^[1-9]\d*$/.test(index) || Number(index) > result.items.length || typeof path !== 'string' || !/^images\/[A-Za-z0-9][A-Za-z0-9._-]*\.(png|jpe?g|webp|avif)$/i.test(path)) {
      throw new Error('本地图片目录包含无效的产品序号或图片路径。');
    }
  }
  let failedImages = 0;
  const photos = await Promise.all(result.items.map(async (item, index) => {
    const path = paths[String(index + 1)];
    try {
      if (!path) throw new Error('missing');
      const response = await fetchImpl(base + path, options);
      if (!response.ok) throw new Error('unavailable');
      const blob = await response.blob();
      if (!/^image\/(png|jpeg|webp|avif)$/i.test(blob.type) || !blob.size || blob.size > MAX_PHOTO_BYTES) throw new Error('invalid');
      return blob;
    } catch (error) {
      if (signal?.aborted) throw error;
      failedImages++;
      item.warnings.push('本地图片未就绪，保存时先使用卡通图，之后可以补图。');
      return null;
    }
  }));
  return { source: records.text, result, photos, failedImages };
}
