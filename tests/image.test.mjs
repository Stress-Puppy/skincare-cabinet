import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeImageUrl, fetchProductImage, IMAGE_MAX_BYTES } from '../dist/product-image.mjs';
import { parseProductText } from '../dist/parser.mjs';

test('image URLs require absolute HTTP(S) and never accept executable or credential-bearing inputs', () => {
  for (const input of [undefined, null, '', '  ']) assert.equal(normalizeImageUrl(input), '');
  assert.equal(normalizeImageUrl(' HTTPS://EXAMPLE.COM/products/图.png?size=800 '), 'https://example.com/products/%E5%9B%BE.png?size=800');
  assert.equal(normalizeImageUrl('http://example.com/image?id=2'), 'http://example.com/image?id=2');
  for (const input of ['image.png', '//example.com/image.png', 'https:/example.com/image.png', 'https://', 'https://example.com/a b.png', 'https://example.com/a\nb.png', 'https://user:pass@example.com/x.png', 'https://user@example.com/x.png', 'https://example.com\\@other.test/x', 'javascript:alert(1)', 'data:image/png;base64,a', 'blob:https://example.com/a', 'file:///tmp/a.png', {}, false, 1, `https://example.com/${'a'.repeat(8192)}`]) assert.equal(normalizeImageUrl(input), null, String(input));
});

test('image fields parse from JSON, aliases and labelled text separately from information sources', () => {
  const parsed = parseProductText('{"name":"Example","image_url":"https://cdn.example.com/a.png","image_source":"https://example.com/products/a","source":"包装说明"}');
  assert.deepEqual(parsed.values, { name: 'Example', imageUrl: 'https://cdn.example.com/a.png', imageSource: 'https://example.com/products/a', source: '包装说明' });
  assert.deepEqual(parsed.warnings, []);
  assert.deepEqual(parseProductText('图片直链：https://cdn.example.com/a.webp\n图片来源页面：https://example.com/a').values, { imageUrl: 'https://cdn.example.com/a.webp', imageSource: 'https://example.com/a' });
});

test('missing, empty and unknown image fields leave existing editor fields untouched', () => {
  for (const value of [undefined, null, '', '未知', '待核对', '未找到', 'unknown']) {
    const parsed = parseProductText(JSON.stringify({ name: 'Only a name', imageUrl: value, imageSource: value }));
    assert.deepEqual(parsed.values, { name: 'Only a name' });
    assert.deepEqual(parsed.warnings, []);
  }
  const parsed = parseProductText('{"imageUrl":"javascript:alert(1)","imageSource":"品牌官网"}');
  assert.deepEqual(parsed.values, {});
  assert.equal(parsed.warnings.length, 2);
});

test('download goes only through the local endpoint and returns a supported image Blob', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/__skincare_image');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(options.body), { url: 'https://example.com/a.png' });
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png; charset=binary' } });
  });
  const blob = await fetchProductImage('https://example.com/a.png');
  assert.equal(blob.type, 'image/png');
  assert.equal(blob.size, 3);
});

test('download rejects invalid input, HTML responses, empty images and advertised oversized images', async t => {
  const responses = [
    new Response('<html>not an image</html>', { headers: { 'Content-Type': 'text/html' } }),
    new Response('', { headers: { 'Content-Type': 'image/png' } }),
    new Response(new Uint8Array([1]), { headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(IMAGE_MAX_BYTES + 1) } }),
  ];
  const mock = t.mock.method(globalThis, 'fetch', async () => responses.shift());
  await assert.rejects(fetchProductImage('data:image/png;base64,AA=='), /完整/);
  assert.equal(mock.mock.callCount(), 0);
  await assert.rejects(fetchProductImage('https://example.com/a'), /图片直链/);
  await assert.rejects(fetchProductImage('https://example.com/a'), /为空/);
  await assert.rejects(fetchProductImage('https://example.com/a'), /15 MB/);
});

test('download stops a streaming response when the body exceeds its limit', async t => {
  let cancelled = false;
  t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(IMAGE_MAX_BYTES)); controller.enqueue(new Uint8Array(1)); },
    cancel() { cancelled = true; },
  }), { headers: { 'Content-Type': 'image/webp' } }));
  await assert.rejects(fetchProductImage('https://example.com/a'), /15 MB/);
  assert.equal(cancelled, true);
});

test('server failures and network failures have recoverable user-facing messages', async t => {
  const responses = [
    new Response(JSON.stringify({ error: '来源网站拒绝下载，请上传图片文件。' }), { status: 403, headers: { 'Content-Type': 'application/json' } }),
    new Response('<html>Unsupported method</html>', { status: 501 }),
  ];
  t.mock.method(globalThis, 'fetch', async () => { if (responses.length) return responses.shift(); throw new TypeError('Failed to fetch'); });
  await assert.rejects(fetchProductImage('https://example.com/a'), /来源网站拒绝/);
  await assert.rejects(fetchProductImage('https://example.com/a'), /重新启动本地网站/);
  await assert.rejects(fetchProductImage('https://example.com/a'), /已保存的图片仍可离线/);
});

test('abort before or during download does not return a late Blob', async t => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(fetchProductImage('https://example.com/a', { signal: controller.signal }), { name: 'AbortError' });
  const active = new AbortController();
  t.mock.method(globalThis, 'fetch', async (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })));
  const pending = fetchProductImage('https://example.com/a', { signal: active.signal });
  active.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});
