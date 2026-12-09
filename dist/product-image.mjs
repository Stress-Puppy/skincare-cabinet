export const IMAGE_MAX_BYTES = 15 * 1024 * 1024;
export const IMAGE_URL_MAX_LENGTH = 8192;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const NETWORK_MESSAGE = '图片链接需要联网才能下载。请检查网络后重试，或直接上传图片文件；已保存的图片仍可离线使用。';

/** Validate a supplied absolute web URL; this does not fetch it or infer a URL. */
export function normalizeImageUrl(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return '';
  if (text.length > IMAGE_URL_MAX_LENGTH || !/^https?:\/\//i.test(text) || /[\s\\\u0000-\u001f\u007f]/.test(text)) return null;
  try {
    const url = new URL(text);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.href.length > IMAGE_URL_MAX_LENGTH) return null;
    return url.href;
  } catch { return null; }
}

/** Download through the local server; callers decode/resize and save the Blob. */
export async function fetchProductImage(value, { signal } = {}) {
  const url = normalizeImageUrl(value);
  if (!url) throw new Error('请填写完整的 http:// 或 https:// 图片链接。');
  if (signal?.aborted) throw signal.reason || new DOMException('已取消图片下载。', 'AbortError');
  if (globalThis.navigator?.onLine === false) throw new Error(NETWORK_MESSAGE);

  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  signal?.addEventListener('abort', abort, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 20000);
  try {
    const response = await fetch('/__skincare_image', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }), signal: controller.signal,
      credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    });
    if (!response.ok) {
      let message = '';
      try {
        const data = await response.json();
        if (typeof data?.error === 'string') message = data.error.trim().slice(0, 500);
      } catch {}
      if (!message && [404, 405, 501].includes(response.status)) message = '图片链接导入暂不可用，请重新启动本地网站后重试，也可以直接上传图片文件。';
      throw new Error(message || '图片未能下载，请确认链接可直接打开图片，或下载图片后上传文件。');
    }
    const type = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (!IMAGE_TYPES.has(type)) {
      await response.body?.cancel();
      throw new Error('这个链接没有返回支持的图片。请使用 JPG、PNG、WebP 或 AVIF 图片直链，或上传图片文件。');
    }
    if (Number(response.headers.get('Content-Length')) > IMAGE_MAX_BYTES) {
      await response.body?.cancel();
      throw new Error('这张图片超过 15 MB，请使用较小的图片或压缩后上传。');
    }
    if (!response.body?.getReader) {
      const blob = await response.blob();
      if (blob.size > IMAGE_MAX_BYTES) throw new Error('这张图片超过 15 MB，请使用较小的图片或压缩后上传。');
      if (!blob.size) throw new Error('下载到的图片为空，请换一个图片链接。');
      return new Blob([blob], { type });
    }
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        size += chunk.byteLength;
        if (size > IMAGE_MAX_BYTES) {
          await reader.cancel();
          throw new Error('这张图片超过 15 MB，请使用较小的图片或压缩后上传。');
        }
        chunks.push(chunk);
      }
    } finally { reader.releaseLock(); }
    if (!size) throw new Error('下载到的图片为空，请换一个图片链接。');
    return new Blob(chunks, { type });
  } catch (error) {
    if (signal?.aborted) throw signal.reason || new DOMException('已取消图片下载。', 'AbortError');
    if (timedOut) throw new Error('图片下载超时，请检查网络后重试，或直接上传图片文件。');
    if (error instanceof TypeError) throw new Error(NETWORK_MESSAGE);
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
