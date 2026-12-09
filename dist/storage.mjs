import {validateCategoryBatch, categoryUpdate} from './category-batch.mjs';
import {validateSampleBatch, sampleUpdate} from './sample-batch.mjs';
import { cropSolidMargins } from './image-background.mjs';
import { parseCost, parseCurrency } from './cost.mjs';
import { validateGiftSourceBatch, giftSourceUpdate } from './gift-source-batch.mjs';
const DB_NAME = 'skincare-cabinet';
let connection;
function openDB() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('products', { keyPath: 'id' });
    req.onsuccess = () => { req.result.onversionchange = () => { req.result.close(); connection = null; }; resolve(req.result); };
    req.onerror = () => { connection = null; reject(req.error); };
    req.onblocked = () => { connection = null; reject(new Error('请关闭其他打开本站的标签页后重试。')); };
  });
  return connection;
}
async function transaction(mode, action) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('products', mode);
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('保存失败，请检查浏览器的可用空间。'));
    tx.onabort = () => reject(tx.error || new Error('操作未完成，原有记录未改变。'));
    const request = action(tx.objectStore('products'));
    if (request) request.onsuccess = () => { result = request.result; };
  });
}
export const listProducts = async () => (await transaction('readonly', store => store.getAll())).map(product => ({ ...product, ...(product.originalPhoto instanceof Blob && product.imageProcessing !== 'crop-v1' ? { photo: product.originalPhoto, imageProcessing: 'crop-v1' } : {}), quantity: product.quantity ?? 1, cost: product.cost ?? 0, currency: product.currency ?? 'AUD', giftSource: product.giftSource ?? '' }));
export const saveProduct = product => transaction('readwrite', store => store.put(product));
export const deleteProduct = id => transaction('readwrite', store => store.delete(id));
export const mergeProducts = products => transaction('readwrite', store => { for (const p of products) store.put(p); });

/** Update selected purchase prices atomically, preserving every other current field. */
export async function updateProductCosts(updates) {
  const ids = new Set();
  for (const update of updates) {
    if (!update.expected?.id || ids.has(update.expected.id) || parseCost(update.cost) === null || parseCurrency(update.currency) === null) {
      throw new Error('请选择不同的产品档案，并核对实付金额。');
    }
    ids.add(update.expected.id);
  }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('products', 'readwrite'), store = tx.objectStore('products');
    let changed = 0, conflict;
    tx.oncomplete = () => resolve(changed);
    tx.onerror = () => reject(conflict || tx.error || new Error('金额保存失败，请重试。'));
    tx.onabort = () => reject(conflict || tx.error || new Error('金额未保存，原有记录保持不变。'));
    const defaults = { quantity: 1, cost: 0, currency: 'AUD', giftSource: '' };
    const fields = ['name', 'brand', 'volume', 'packSize', 'status', 'expiryDate', 'openedDate', 'quantity', 'cost', 'currency', 'giftSource'];
    for (const { expected, cost, currency } of updates) {
      const request = store.get(expected.id);
      request.onsuccess = () => {
        const current = request.result;
        if (!current || fields.some(key => (current[key] ?? defaults[key] ?? '') !== (expected[key] ?? defaults[key] ?? ''))) {
          conflict = new Error('有产品档案刚刚发生变化，本次未更新任何金额。请重新读取后核对。');
          tx.abort(); return;
        }
        const amount = parseCost(cost), unit = parseCurrency(currency), giftSource = amount > 0 ? '' : current.giftSource || '';
        if (parseCost(current.cost) === amount && parseCurrency(current.currency) === unit && (current.giftSource || '') === giftSource) return;
        store.put({ ...current, cost: amount, currency: unit, giftSource, updatedAt: new Date().toISOString() });
        changed++;
      };
    }
  });
}

/** Set a source on selected zero-cost records, atomically against current data. */
export async function updateGiftSources(expectedProducts, giftSource) {
  const selections = validateGiftSourceBatch(expectedProducts, giftSource);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('products', 'readwrite'), store = tx.objectStore('products');
    const now = new Date().toISOString();
    let changed = 0, failure;
    tx.oncomplete = () => resolve({ changed });
    tx.onerror = () => reject(failure || tx.error || new Error('来源保存失败，请重新读取后核对。'));
    tx.onabort = () => reject(failure || tx.error || new Error('来源未保存，原有记录保持不变。请重新读取后核对。'));
    for (const expected of selections) {
      const request = store.get(expected.id);
      request.onsuccess = () => {
        try {
          const updated = giftSourceUpdate(request.result, expected, giftSource, now);
          if (updated) { store.put(updated); changed++; }
        } catch (error) { failure = error; tx.abort(); }
      };
    }
  });
}

/** Mark package format against latest records, atomically preserving all other fields. */
export async function markProductsAsSamples(expectedProducts) {
  const selections = validateSampleBatch(expectedProducts);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('products', 'readwrite'), store = tx.objectStore('products');
    const now = new Date().toISOString();
    let changed = 0, failure;
    tx.oncomplete = () => resolve({changed});
    tx.onerror = () => reject(failure || tx.error || new Error('小样标记保存失败，请重试。'));
    tx.onabort = () => reject(failure || tx.error || new Error('小样标记未保存，原有记录保持不变。'));
    for (const expected of selections) {
      const request = store.get(expected.id);
      request.onsuccess = () => {
        try { store.put(sampleUpdate(request.result, expected, now)); changed++; }
        catch (error) { failure = error; tx.abort(); }
      };
    }
  });
}

/** Set selected categories atomically without changing package format or artwork. */
export async function updateProductCategories(expectedProducts, category) {
  const selections=validateCategoryBatch(expectedProducts, category);
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('products','readwrite'),store=tx.objectStore('products'),now=new Date().toISOString();
    let changed=0,failure;
    tx.oncomplete=()=>resolve({changed});
    tx.onerror=()=>reject(failure||tx.error||new Error('分类保存失败，请重试。'));
    tx.onabort=()=>reject(failure||tx.error||new Error('本次未保存分类，请重新读取后核对。'));
    for(const expected of selections){
      const request=store.get(expected.id);
      request.onsuccess=()=>{
        try{const updated=categoryUpdate(request.result,expected,category,now);if(updated){store.put(updated);changed++;}}
        catch(error){failure=error;tx.abort();}
      };
    }
  });
}

/** Patch photos only, reading current records inside the same transaction. */
export async function fillMissingProductPhotos(updates) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('products', 'readwrite');
    const store = tx.objectStore('products');
    let filled = 0;
    tx.oncomplete = () => resolve(filled);
    tx.onerror = () => reject(tx.error || new Error('图片保存失败，请重试。'));
    tx.onabort = () => reject(tx.error || new Error('图片保存未完成，原有记录未改变。'));
    for (const { expected, image } of updates) {
      const request = store.get(expected.id);
      request.onsuccess = () => {
        const current = request.result;
        if (!current || current.photo instanceof Blob || current.originalPhoto instanceof Blob) return;
        if (['name', 'brand', 'volume', 'packSize'].some(field => (current[field] ?? '') !== (expected[field] ?? ''))) return;
        if (!(image.photo instanceof Blob) || !image.photo.size) return;
        store.put({ ...current, photo: image.photo, originalPhoto: image.originalPhoto || null,
          imageProcessing: 'crop-v1', imageUrl: image.imageUrl, imageSource: image.imageSource,
          imageMatchNote: image.imageMatchNote || '', retryImageUrl: '', retryImageSource: '',
          updatedAt: new Date().toISOString() });
        filled++;
      };
    }
  });
}
export function blobDataURL(blob) {
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
}
export async function prepareImage(file) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) throw new Error('请选择 JPG、PNG、WebP 或 AVIF 图片；HEIC 请先转换为 JPG。');
  if (file.size > 15 * 1024 * 1024) throw new Error('这张图片超过 15 MB，请压缩后再试。');
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error('图片无法读取，请换一张 JPG 或 PNG 图片。'); }
  try {
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d'); ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .86));
    if (!blob) throw new Error('图片处理失败，请重试。');
    return blob;
  } finally { bitmap.close(); }
}

/** Prepare a new upload/link image; crop blank margins only and retain the original. */
export async function prepareProductImage(file) {
  const original = await prepareImage(file);
  let bitmap;
  try {
    bitmap = await createImageBitmap(original);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0);
    const result = cropSolidMargins(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (!result.removed) return { photo: original, originalPhoto: null, backgroundRemoved: false, imageProcessing: 'crop-v1' };
    canvas.width = result.width; canvas.height = result.height;
    ctx.putImageData(new ImageData(result.data, result.width, result.height), 0, 0);
    const photo = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!photo) return { photo: original, originalPhoto: null, backgroundRemoved: false, imageProcessing: 'crop-v1' };
    return { photo, originalPhoto: original, backgroundRemoved: true, imageProcessing: 'crop-v1' };
  } catch {
    // A margin-cropping issue must never prevent keeping a valid upload.
    return { photo: original, originalPhoto: null, backgroundRemoved: false, imageProcessing: 'crop-v1' };
  } finally { bitmap?.close(); }
}
