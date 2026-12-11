import { helpTip, mountHelpTooltips } from './help-tooltip.mjs';
import { formatProductName, chineseProductName } from './product-name.mjs';
import {canMarkSample} from './sample-batch.mjs';
import { categories } from './categories.mjs';
import { brandKey, brandGroups, brandLogoFor, brandHref, brandRoute, resolveBrandFilter, loadBrandLogos } from './brands.mjs';
import { todayLocal, expiryInfo } from './domain.mjs';
import { mountProductLayouts } from './layout.mjs';
import { findPhotoRepairs } from './photo-repair.mjs';
import { parseCost, parseCurrency, parseGiftSource, formatCost, compareProductPrice } from './cost.mjs';
import { planProductEntries, resolveProductEntries, collisionQuantities } from './product-dedup.mjs';
import { parsePackSize, productPackSize, suggestPackSize } from './pack-size.mjs';
import { parseBatchProductText } from './batch-parser.mjs';
import { preparedBatchKey, loadPreparedBatch, withoutPreparedBatch } from './prepared-batches.mjs';
import { parseProductText, normalizeDate } from './parser.mjs';
import { normalizeImageUrl, fetchProductImage } from './product-image.mjs';
import { gptPrompt } from './prompt.mjs';
import { productArt, iconArt, heroArt } from './illustrations.mjs';
import { iconPickerField, mountIconPicker, parseIconId, isValidIconId } from './icon-picker.mjs';
import { parseIconColor } from './icon-colors.mjs';
import { canSetGiftSource } from './gift-source-batch.mjs';
import { parseQuantity, productQuantity, totalQuantity } from './quantity.mjs';
import { quantityField, mountQuantityControl } from './quantity-control.mjs';
import { listProducts, saveProduct, deleteProduct, mergeProducts, updateProductCategories, markProductsAsSamples, updateGiftSources, fillMissingProductPhotos, blobDataURL, prepareImage, prepareProductImage } from './storage.mjs';

const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const statusNames = { unopened: '未开封', opened: '使用中', finished: '已空瓶' };
const views = { overview: '我的护肤台', products: '瓶瓶罐罐', samples: '小样专区', brand: '品牌瓶罐', reminders: '到期提醒', finished: '空瓶档案' };
const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  masonry: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  horizontal: '<rect x="3" y="3" width="6" height="7" rx="1.5"/><path d="M13 5h8M13 8h5"/><rect x="3" y="14" width="6" height="7" rx="1.5"/><path d="M13 16h8M13 19h5"/>',
  bottle: '<path d="M9 3h6v4H9zM8 7h8l2 4v9a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-9l2-4Z"/><path d="M9 13h6M9 16h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload: '<path d="M12 16V3m-4 4 4-4 4 4M4 16v5h16v-5"/>',
  sparkle: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
  alert: '<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v5m0 3v.2"/>',
  leaf: '<path d="M20 3C8 2 2 9 6 16s16 4 14-13ZM5 21l10-12"/>',
  photo: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-5 5 6"/>',
  file: '<path d="M14 3H5v18h14V8l-5-5Zm0 0v5h5M8 12h8M8 16h8"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.bottle}</svg>`;
const bottleArt = (large = false) => heroArt(large);
const packSizeNames = { '': '未标记', sample: '小样', full: '正装' };
const productIllustration = product => {
  const size = productPackSize(product);
  const art = isValidIconId(product.iconId) ? iconArt(product.iconId, product.iconColor) : productArt(product.category, product.iconColor);
  return art.replace('class="product-art"', `class="product-art pack-${size || 'unknown'}"`);
};
const packSizeField = p => `<div class="field"><span class="field-heading"><label for="editor-packSize">小样 / 正装</label>${helpTip('小样 / 正装', '优先看产品标注；未明确标注时，50 mL 及以上预选正装。可以手动修改，卡片只用图标大小区分。', 'pack-size-help')}</span><select id="editor-packSize" name="packSize" aria-describedby="pack-size-help">${Object.entries(packSizeNames).map(([key,label]) => `<option value="${key}" ${productPackSize(p) === key ? 'selected' : ''}>${label}</option>`).join('')}</select></div>`;
let editorIconPicker = null;
let packSizeManual = false, batchDrafts = [], editingBatchIndex = null, batchSource = '', batchAbort = null, batchParsedSource = '', batchReplacement = null;
let batchUsesLocalImages = false;


let products = [], view = brandRoute(location.hash).view;
let brandFilter = brandRoute(location.hash).brand, brandLogos = new Map();
let query = '', category = '', statusFilter = '', sort = 'deadline', loadError = '';
const layoutClasses = { masonry: 'is-masonry', horizontal: 'is-horizontal' };
let layoutMode = 'masonry', cleanupProductLayouts = () => {};
try {
  const saved = localStorage.getItem('skincare-layout');
  if (Object.hasOwn(layoutClasses, saved)) layoutMode = saved;
  else if (saved === 'standard') localStorage.setItem('skincare-layout', layoutMode);
} catch {}
let imageURLs = [], modalURLs = [], pendingPhoto = null, pendingOriginalPhoto = null, editingID = null, toastTimer, busy = false;
let pendingImageSource = { imageUrl: '', imageSource: '' }, failedImageRequest = null, editorSession = 0;
const modal = $('#modal');
mountHelpTooltips(modal);
const sourceLabel = source => ({ package: '包装有效期', pao: '开封后期限', both: '包装与开封期限', unknown: '日期待补充' }[source]);
const formatDate = date => date ? date.replaceAll('-', '.') : '待补充';
const giftLabels = { friend: '🎁', promotion: '🛍️', unknown: '❓' };
const giftAccessibleNames = { friend: '朋友送的', promotion: '促销送的', unknown: '忘记来源' };
let bulkEditType = 'source';
let bulkSourceMode = false, bulkSourceChoice = '', bulkSourceMessage = '', visibleCollection = [];
const bulkSourceSelection = new Map();
const canChooseSource = product => bulkEditType === 'category' ? !!product : bulkEditType === 'sample' ? canMarkSample(product) : canSetGiftSource(product);
function clearBulkSourceSelection() { bulkSourceSelection.clear(); bulkSourceMessage = ''; }
function exitBulkSource() { bulkSourceMode = false; bulkEditType = 'source'; bulkSourceChoice = ''; clearBulkSourceSelection(); }
function bulkSourceBar() {
  const eligible = visibleCollection.filter(canChooseSource), chosen = [...bulkSourceSelection.values()];
  if (bulkEditType === 'category') return `<section id="bulk-source-bar" class="bulk-source-bar" aria-label="批量分类"><div class="bulk-source-summary"><strong role="status" aria-live="polite">已选 ${chosen.length} 条${chosen.length ? ` · 共 ${totalQuantity(chosen)} 瓶` : ''}</strong><span>选择产品和目标分类，应用后统一保存</span></div><div class="bulk-source-actions"><div class="bulk-source-selection"><button type="button" class="text-button" data-action="bulk-source-all" ${busy || !eligible.length ? 'disabled' : ''}>全选当前结果</button><button type="button" class="text-button" data-action="bulk-source-clear" ${busy || !chosen.length ? 'disabled' : ''}>取消选择</button></div><label class="sr-only" for="bulk-category-choice">目标分类</label><select id="bulk-category-choice" aria-label="目标分类" ${busy ? 'disabled' : ''}><option value="">选择分类</option>${categories.map(c=>`<option value="${esc(c)}" ${bulkSourceChoice===c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><button type="button" class="button primary small" data-action="bulk-category-apply" ${busy || !chosen.length || !categories.includes(bulkSourceChoice) ? 'disabled' : ''}>${busy ? '正在保存…' : `应用到 ${chosen.length} 条`}</button><button type="button" class="text-button" data-action="bulk-source-exit" ${busy ? 'disabled' : ''}>退出批量</button></div>${bulkSourceMessage ? `<p class="bulk-source-error" role="alert">${esc(bulkSourceMessage)}</p>` : ''}</section>`;
  if (bulkEditType === 'sample') return `<section id="bulk-source-bar" class="bulk-source-bar" aria-label="批量标记小样"><div class="bulk-source-summary"><strong role="status" aria-live="polite">已选 ${chosen.length} 条${chosen.length ? ` · 共 ${totalQuantity(chosen)} 瓶` : ''}</strong><span>勾选后统一标记为小样，已是小样的产品会变灰</span></div><div class="bulk-source-actions"><div class="bulk-source-selection"><button type="button" class="text-button" data-action="bulk-source-all" ${busy || !eligible.length ? 'disabled' : ''}>全选当前结果</button><button type="button" class="text-button" data-action="bulk-source-clear" ${busy || !chosen.length ? 'disabled' : ''}>取消选择</button></div><button type="button" class="button primary small" data-action="bulk-sample-apply" ${busy || !chosen.length ? 'disabled' : ''}>${busy ? '正在保存…' : `将 ${chosen.length} 条设为小样`}</button><button type="button" class="text-button" data-action="bulk-source-exit" ${busy ? 'disabled' : ''}>退出批量</button></div>${bulkSourceMessage ? `<p class="bulk-source-error" role="alert">${esc(bulkSourceMessage)}</p>` : ''}</section>`;
  return `<section id="bulk-source-bar" class="bulk-source-bar" aria-label="批量设置获得来源"><div class="bulk-source-summary"><strong role="status" aria-live="polite">已选 ${chosen.length} 条${chosen.length ? ` · 共 ${totalQuantity(chosen)} 瓶` : ''}</strong><span>仅选择金额为 0 且未标记来源的记录</span></div><div class="bulk-source-actions"><div class="bulk-source-selection"><button type="button" class="text-button" data-action="bulk-source-all" ${busy || !eligible.length ? 'disabled' : ''}>全选当前结果</button><button type="button" class="text-button" data-action="bulk-source-clear" ${busy || !chosen.length ? 'disabled' : ''}>取消选择</button></div><div class="bulk-source-choices" role="group" aria-label="选择获得来源">${Object.entries(giftLabels).map(([value, label]) => `<button type="button" class="bulk-source-choice" data-action="bulk-source-choice" data-value="${value}" aria-label="${giftAccessibleNames[value]}" aria-pressed="${bulkSourceChoice === value}" ${busy ? 'disabled' : ''}>${label}</button>`).join('')}</div><button type="button" class="button primary small" id="bulk-source-apply" data-action="bulk-source-apply" ${busy || !chosen.length || !bulkSourceChoice ? 'disabled' : ''}>${busy ? '正在保存…' : `应用到 ${chosen.length} 条`}</button><button type="button" class="text-button" data-action="bulk-source-exit" ${busy ? 'disabled' : ''}>退出批量</button></div>${bulkSourceMessage ? `<p class="bulk-source-error" role="alert">${esc(bulkSourceMessage)}</p>` : ''}</section>`;
}
function refreshBulkSourceUI() {
  const bar = $('#bulk-source-bar');
  if (bar) bar.outerHTML = bulkSourceBar();
  document.querySelectorAll('[data-bulk-source-id]').forEach(input => {
    const chosen = bulkSourceSelection.has(input.dataset.bulkSourceId);
    input.checked = chosen;
    input.closest('.product-card').classList.toggle('is-bulk-selected', chosen);
    input.closest('.product-card').querySelector('.product-open').setAttribute('aria-pressed', String(chosen));
  });
}
function chooseBulkSourceProduct(id, checked) {
  const product = visibleCollection.find(p => p.id === id);
  if (!bulkSourceMode || busy || !product || !canChooseSource(product)) return;
  if (checked) bulkSourceSelection.set(id, product); else bulkSourceSelection.delete(id);
  bulkSourceMessage = ''; refreshBulkSourceUI();
}
async function applyBulkSource() {
  if (busy || bulkEditType !== 'source' || !bulkSourceMode || !bulkSourceSelection.size || !Object.hasOwn(giftLabels, bulkSourceChoice)) return;
  const expected = [...bulkSourceSelection.values()], choice = bulkSourceChoice;
  busy = true; bulkSourceMessage = ''; render();
  let changed;
  try { ({ changed } = await updateGiftSources(expected, choice)); clearBulkSourceSelection(); }
  catch (error) { bulkSourceMessage = errorMessage(error); }
  finally { busy = false; await reload(); }
  if (changed !== undefined) notify(changed ? `已将 ${changed} 条记录标记为 ${giftLabels[choice]}` : `所选记录已经是 ${giftLabels[choice]}`);
}
async function applyBulkSamples() {
  if (busy || !bulkSourceMode || bulkEditType !== 'sample' || !bulkSourceSelection.size) return;
  const expected = [...bulkSourceSelection.values()];
  busy = true; bulkSourceMessage = ''; render();
  let changed;
  try { ({changed} = await markProductsAsSamples(expected)); clearBulkSourceSelection(); }
  catch (error) { bulkSourceMessage = errorMessage(error); }
  finally { busy = false; await reload(); }
  if (changed !== undefined) notify(`已将 ${changed} 条记录设为小样，可以到“小样专区”查看。`);
}
async function applyBulkCategories() {
  if (busy || !bulkSourceMode || bulkEditType!=='category' || !bulkSourceSelection.size || !categories.includes(bulkSourceChoice)) return;
  const expected=[...bulkSourceSelection.values()], category=bulkSourceChoice;
  busy=true;bulkSourceMessage='';render();let changed;
  try{({changed}=await updateProductCategories(expected,category));clearBulkSourceSelection();}
  catch(error){bulkSourceMessage=errorMessage(error);}
  finally{busy=false;await reload();}
  if(changed!==undefined)notify(`已将 ${changed} 条记录归入“${category}”。`);
}
const giftLabel = product => parseCost(product.cost) === 0 ? giftLabels[parseGiftSource(product.giftSource)] || '' : '';
const costLabel = product => giftLabel(product) || formatCost(product);
const quantityBadge = p => productQuantity(p) > 1 ? `<span class="product-quantity" aria-label="数量 ${productQuantity(p)}">×${productQuantity(p)}</span>` : '';
function objectURL(blob, list = imageURLs) { if (!(blob instanceof Blob)) return ''; const url = URL.createObjectURL(blob); list.push(url); return url; }
function notify(message) { $('#toast').textContent = message; $('#toast').classList.add('visible', 'show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('visible', 'show'), 3800); }
function errorMessage(error) { return error?.name === 'QuotaExceededError' ? '浏览器空间不足，保存没有完成。请先导出备份并释放空间。' : error?.message || '操作没有完成，请重试。'; }
function setError(message) { const node = $('#form-error', modal); if (node) { node.textContent = message; node.scrollIntoView({ block: 'nearest' }); } else notify(message); }
function statusFor(p) {
  const info = expiryInfo(p);
  if (productPackSize(p) === 'sample' && !info.deadline && info.state !== 'finished') return {...info, text: ''};
  const text = info.state === 'finished' ? '已经空瓶啦' : info.state === 'expired' ? `已到期 ${Math.abs(info.days)} 天` : info.days === 0 ? '今天到期' : info.state === 'soon' ? `${info.days} 天后到期` : info.state === 'unopened' ? `开封后 ${p.paoMonths} 个月` : info.state === 'unknown' ? '日期待补充' : `${info.days} 天后到期`;
  return { ...info, text };
}
function deadlineSort(a, b) { return (expiryInfo(a).days ?? Infinity) - (expiryInfo(b).days ?? Infinity) || b.updatedAt.localeCompare(a.updatedAt); }
function activeProducts() { return products.filter(p => p.status !== 'finished'); }
function photoRepairButton() {
  const count = findPhotoRepairs(products).length;
  return count ? `<button class="button secondary" data-action="repair-photos" ${busy ? 'disabled' : ''}>${icon('photo')}补齐图片 · ${count}</button>` : '';
}
async function repairPhotos() {
  if (busy) return;
  busy = true;
  const showProgress = text => document.querySelectorAll('[data-action="repair-photos"]').forEach(button => { button.disabled = true; button.textContent = text; });
  showProgress('准备补图…');
  try {
    const matches = findPhotoRepairs(await listProducts());
    const prepared = new Map(), updates = [];
    let failed = 0;
    for (const [index, { product, candidate }] of matches.entries()) {
      showProgress(`正在补图 ${index + 1}/${matches.length}`);
      try {
        if (!prepared.has(candidate.photoPath)) {
          const response = await fetch(candidate.photoPath, { cache: 'no-store' });
          if (!response.ok) throw new Error('本地图片暂时无法读取。');
          prepared.set(candidate.photoPath, await prepareProductImage(await response.blob()));
        }
        updates.push({ expected: product, image: { ...prepared.get(candidate.photoPath),
          imageUrl: candidate.imageUrl, imageSource: candidate.imageSource, imageMatchNote: candidate.imageMatchNote || '' } });
      } catch { failed++; }
    }
    const filled = await fillMissingProductPhotos(updates);
    await reload();
    notify(`已补齐 ${filled} 条记录的图片，可离线查看。${failed ? `另有 ${failed} 张未能读取，可以稍后重试。` : ''}`);
  } catch (error) { notify(errorMessage(error)); }
  finally { busy = false; render(); }
}
function urgentProducts() { return activeProducts().filter(p => ['expired', 'soon'].includes(expiryInfo(p).state)).sort(deadlineSort); }
function renderNav() {
  const counts = { products: totalQuantity(products.filter(p => productPackSize(p) === 'full')), samples: totalQuantity(products.filter(p => productPackSize(p) === 'sample')), reminders: totalQuantity(urgentProducts()), finished: totalQuantity(products.filter(p => p.status === 'finished')) };
  $('#navigation').innerHTML = Object.entries(views).filter(([key]) => key !== 'brand').map(([key, title]) => `<a class="nav-item ${view === key ? 'active' : ''}" href="#${key}" ${view === key ? 'aria-current="page"' : ''}>${icon({overview: 'grid', products: 'bottle', samples: 'sparkle', reminders: 'clock', finished: 'check'}[key])}<span>${title}</span>${counts[key] != null ? `<span class="nav-count">${counts[key]}</span>` : ''}</a>`).join('');
  $('#breadcrumb-title').textContent = views[view];
}
function layoutControls() {
  return `<div class="collection-view-controls"><div class="layout-toggle" role="group" aria-label="排列方式">${[['masonry', '整齐卡片'], ['horizontal', '横向卡片']].map(([value, label]) => `<button type="button" class="layout-option ${layoutMode === value ? 'is-active' : ''}" data-action="layout" data-value="${value}" aria-label="${label}" title="${label}" aria-pressed="${layoutMode === value}">${icon(value)}</button>`).join('')}</div></div>`;
}
function productCard(p) {
  const info = statusFor(p), url = objectURL(p.photo), sample = productPackSize(p) === 'sample';
  const miniArt = `<span class="product-mini-art" title="${packSizeNames[productPackSize(p)]}" aria-label="${packSizeNames[productPackSize(p)]}">${productIllustration(p)}</span>`;
  const selecting = bulkSourceMode && view !== 'overview', eligible = canChooseSource(p), chosen = bulkSourceSelection.has(p.id);
  const checkbox = selecting ? `<label class="bulk-source-check" ${!eligible ? `title="${bulkEditType === 'sample' ? '已标记为小样，可在单个产品档案中修改' : parseCost(p.cost) === 0 ? '已标记来源，可在单个产品档案中修改' : '仅金额为 0 的记录可设置来源'}"` : ''}><input type="checkbox" data-bulk-source-id="${esc(p.id)}" aria-label="选择 ${esc(formatProductName(p.name))}" ${chosen ? 'checked' : ''} ${busy || !eligible ? 'disabled' : ''}></label>` : '';
  return `<article class="product-card${sample ? ' is-sample-card' : ''}${selecting ? ' is-bulk-selectable' : ''}${selecting && chosen ? ' is-bulk-selected' : ''}${selecting && !eligible ? ' is-bulk-ineligible' : ''}">${checkbox}<button class="product-open" data-action="${selecting ? 'bulk-source-toggle' : 'detail'}" data-id="${esc(p.id)}" aria-label="${selecting ? '选择' : '查看'} ${esc(formatProductName(p.name))}" ${selecting ? `aria-pressed="${chosen}" ${busy || !eligible ? 'disabled' : ''}` : ''}><div class="product-visual ${esc(p.category)} ${url ? 'has-photo' : ''}">${url ? `<img src="${url}" alt="${esc(formatProductName(p.name))}的照片" loading="${layoutMode === 'masonry' ? 'eager' : 'lazy'}" decoding="async">` : `<div class="product-placeholder">${productIllustration(p)}</div>`}<span class="product-state">${statusNames[p.status]}</span></div><div class="product-body"><div class="product-summary"><div class="product-copy"><p class="product-brand">${esc(p.brand || '品牌待补充')}</p><div class="product-name-row"><h3 class="product-name" title="${esc(formatProductName(p.name))}">${esc(chineseProductName(p.name))}</h3>${quantityBadge(p)}</div><p class="product-meta">${esc(p.category)}${p.volume ? ` · ${esc(p.volume)}` : ''}</p><p class="product-cost"><strong title="${esc(formatCost(p))}">${esc(costLabel(p))}</strong>${sample ? miniArt : ''}</p></div>${sample ? '' : miniArt}</div>${info.text ? `<div class="product-footer"><span class="status-badge ${info.state}">${esc(info.text)}</span>${info.state === 'unopened' || productPackSize(p) === 'sample' && !info.deadline ? '' : `<span class="deadline">${formatDate(info.deadline)}</span>`}</div>` : '<div class="product-footer is-undated-sample" aria-hidden="true"></div>'}${info.incomplete && p.status !== 'finished' ? '<span class="incomplete-note">期限资料待补充</span>' : ''}</div></button></article>`;
}
function emptyState(title = '第一瓶，准备入驻了吗？', text = '把照片和 GPT 整理的文字放进来，瓶瓶罐罐就有自己的档案了。', action = 'add') {
  return `<div class="empty-state"><div class="empty-art">${bottleArt()}</div><h3>${title}</h3><p>${text}</p>${action ? `<button class="button primary" data-action="${action}">${icon('plus')}新瓶罐报到</button>` : ''}</div>`;
}
function reminderRows(items, limit = Infinity) {
  return items.slice(0, limit).map(p => { const info = statusFor(p); return `<button class="reminder-item" data-action="detail" data-id="${esc(p.id)}"><span class="reminder-icon ${info.state}">${icon(info.state === 'expired' ? 'alert' : 'clock')}</span><span class="reminder-copy"><strong>${esc(formatProductName(p.name))}</strong><span>${sourceLabel(info.source)} · ${formatDate(info.deadline)}</span></span><span class="reminder-date ${info.state}">${info.days === 0 ? '今天' : info.days < 0 ? '已到期' : `${info.days} 天`}</span></button>`; }).join('');
}
function renderBrandDirectory() {
  const brands = brandGroups(products);
  if (!brands.length) return '';
  return `<section class="brand-directory" aria-label="品牌入口"><nav class="brand-grid" aria-label="按品牌查看产品">${brands.map(brand => {
    const logo = brandLogoFor(brand, brandLogos);
    if (!logo) return `<a class="brand-tile is-text-only" data-brand-key="${esc(brand.key)}" href="${esc(brandHref(brand.key))}" title="${esc(brand.name)} · ${brand.quantity} 瓶" aria-label="查看 ${esc(brand.name)} 的全部 ${brand.quantity} 瓶产品"><span class="brand-text-name">${esc(brand.name)}</span></a>`;
    return `<a class="brand-tile" data-brand-key="${esc(brand.key)}" href="${esc(brandHref(brand.key))}" title="${esc(brand.name)} · ${brand.quantity} 瓶" aria-label="查看 ${esc(brand.name)} 的全部 ${brand.quantity} 瓶产品"><span class="brand-logo-frame${logo?.tone === 'light' ? ' is-light-logo' : ''}">${logo ? `<img class="brand-logo" src="${esc(logo.src)}" alt="" loading="lazy" decoding="async">` : ''}<span class="brand-logo-fallback" ${logo ? 'hidden' : ''}>${esc(brand.name)}</span></span></a>`;
  }).join('')}</nav></section>`;
}
function mountBrandLogoFallbacks() {
  for (const image of document.querySelectorAll('.brand-logo')) {
    const fallback = () => { image.hidden = true; image.parentElement.classList.remove('is-light-logo'); image.parentElement.querySelector('.brand-logo-fallback').hidden = false; };
    image.addEventListener('error', fallback, { once: true });
    if (image.complete && !image.naturalWidth) fallback();
  }
}
function syncBrandFilter() {
  const requested = brandRoute(location.hash);
  brandFilter = resolveBrandFilter(products, requested.brand)?.key || '';
  if (requested.brand && !brandFilter) { view = 'overview'; history.replaceState(history.state, '', `${location.pathname}${location.search}#overview`); }
}
function brandFilterBanner() {
  const brand = resolveBrandFilter(products, brandFilter);
  return brand ? `<div class="brand-filter-banner" role="status"><p><span>当前品牌</span><strong>${esc(brand.name)}</strong></p><a class="text-button" href="#overview" data-clear-brand>返回品牌列表</a></div>` : '';
}
function renderOverview() {
  const active = activeProducts(), urgent = urgentProducts(), opened = active.filter(p => p.status === 'opened'), unopened = active.filter(p => p.status === 'unopened');
  const stats = [ ['在用的瓶罐', totalQuantity(opened), '每天的照顾，有迹可循', 'bottle', 'products', 'opened'], ['还没拆的新货', totalQuantity(unopened), '轮到你时，再开封', 'archive', 'products', 'unopened'], ['需要留意的日期', totalQuantity(urgent), '已到期 / 30 天内到期', 'clock', 'reminders', ''], ['已经空瓶', totalQuantity(products) - totalQuantity(active), '认真用完，也值得记录', 'check', 'finished', ''] ];
  return `<section class="hero"><div class="hero-copy"><p class="hero-kicker">A LITTLE CARE, EVERY DAY</p><h1 class="hero-title">今天也要照顾好<br>这张脸呀<span class="title-star">✳</span></h1><p class="hero-text">瓶瓶罐罐有数，护肤不用靠记忆。</p><div class="button-row"><button class="button primary" data-action="add">${icon('plus')}新瓶罐报到</button>${photoRepairButton()}<button class="button secondary" data-action="batch-add">批量录入</button></div></div><div class="hero-art"><div class="hero-illustration">${bottleArt(true)}<span class="sticker">glow</span></div></div></section>
    <section class="stats-grid" aria-label="瓶罐概况">${stats.map(([label, num, caption, ico, to, filter]) => `<button class="stat-card" data-action="navigate" data-view="${to}" data-filter="${filter}"><div><span class="stat-label">${label}</span><strong class="stat-number">${num}<small> 瓶</small></strong><p class="stat-caption">${caption}</p></div><span class="stat-icon">${icon(ico)}</span></button>`).join('')}</section>
    <div class="content-grid"><section class="panel overview-panel"><div class="panel-heading collection-panel-heading"><div><h2 class="panel-title">我的瓶罐小分队</h2><p class="panel-subtitle">正在服役的、等待上场的，都在这里。</p></div><div class="panel-collection-actions">${layoutControls()}<a class="text-button" href="#products">查看全部</a></div></div>${active.length ? `<div class="product-grid overview-products ${layoutClasses[layoutMode]}">${active.sort(deadlineSort).slice(0, layoutMode === 'masonry' ? 12 : 9).map(productCard).join('')}</div>` : emptyState()}</section>
    <div class="side-stack"><section class="panel"><div class="panel-heading"><h2 class="panel-title">${icon('clock')}日期小雷达</h2><a class="text-button" href="#reminders">全部</a></div>${urgent.length ? `<div class="reminder-list">${reminderRows(urgent, 4)}</div>` : `<div class="quiet-state"><span class="quiet-symbol">${icon('leaf')}</span><h3>暂时没有到期提醒</h3><p>${active.length ? '已知日期中，没有 30 天内到期的瓶罐。' : '填好日期后，快到期的瓶罐会在这里集合。'}</p></div>`}<p class="panel-footnote">${active.some(p => expiryInfo(p).incomplete) ? '有瓶罐的日期资料不完整，记得补充。' : '按已知期限提醒；两种期限都有时取较早日期。'}</p></section>
    <section class="note-card"><span class="note-tag">给 GPT 的小抄</span><h2 class="note-title">拍照问它，<br>资料交给这里。</h2><p class="note-copy">让 GPT 查找产品图片，把资料整理成方便导入的格式。</p><button class="button secondary" data-action="copy-prompt">${icon('file')}复制提示词</button><button class="text-button import-shortcut" data-action="import-text">已经有文字了？现在录入</button></section></div></div>${renderBrandDirectory()}`;
}
function toolbar() {
  return `<div class="toolbar"><label class="sr-only" for="search">搜索护肤品</label><input class="search-input" id="search" type="search" placeholder="搜索名称、品牌或备注…" value="${esc(query)}"><label class="sr-only" for="category-filter">筛选品类</label><select class="filter-select" id="category-filter"><option value="">全部品类</option>${categories.map(c => `<option ${category === c ? 'selected' : ''}>${c}</option>`).join('')}</select><label class="sr-only" for="sort">排序</label><select class="filter-select" id="sort"><option value="deadline" ${sort === 'deadline' ? 'selected' : ''}>到期时间优先</option><option value="recent" ${sort === 'recent' ? 'selected' : ''}>最近更新优先</option><option value="name" ${sort === 'name' ? 'selected' : ''}>名称排序</option><option value="price-asc" ${sort === 'price-asc' ? 'selected' : ''}>价格从低到高</option><option value="price-desc" ${sort === 'price-desc' ? 'selected' : ''}>价格从高到低</option></select></div>${['products', 'samples', 'brand'].includes(view) ? `<div class="filter-chips" role="group" aria-label="使用状态">${[['', '全部'], ['opened', '使用中'], ['unopened', '未开封'], ['finished', '已空瓶'], ['unknown', '资料待补充']].map(([value, label]) => `<button class="filter-chip ${statusFilter === value ? 'active' : ''}" data-action="filter" data-value="${value}" aria-pressed="${statusFilter === value}">${label}</button>`).join('')}</div>` : ''}`;
}
function bulkActions(selected) {
  return `<details class="bulk-actions"><summary class="button secondary" data-bulk-actions-trigger>批量操作<svg class="icon bulk-actions-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></summary><div class="bulk-actions-options" role="group" aria-label="批量操作">${!bulkSourceMode ? `<button type="button" data-action="bulk-source-start" ${selected.some(canSetGiftSource) ? '' : 'disabled'}>${icon('bottle')}批量来源</button>` : ''}${['products', 'brand'].includes(view) && !bulkSourceMode ? `<button type="button" data-action="bulk-sample-start">${icon('check')}标记小样</button>` : ''}${!bulkSourceMode ? `<button type="button" data-action="bulk-category-start">${icon('grid')}批量分类</button>` : ''}<button type="button" data-action="batch-add">${icon('upload')}批量录入</button></div></details>`;
}
function renderCollection() {
  const subtitles = { brand: '这个品牌的正装、小样，都在这里。', samples: '小小一支，也要好好用。你的小样都在这里。', products: '正装瓶罐在这里，小样去隔壁的小样专区。', reminders: '把日期放在眼前，就少一点“怎么已经过期了”。', finished: '那些认真用完的瓶瓶罐罐，值得拥有姓名。' };
  let selected = view === 'finished' ? products.filter(p => p.status === 'finished') : view === 'reminders' ? urgentProducts() : [...products];
  if (view === 'products') selected = selected.filter(p => productPackSize(p) === 'full');
  if (view === 'samples') selected = selected.filter(p => productPackSize(p) === 'sample');
  const q = query.trim().toLocaleLowerCase();
  selected = selected.filter(p => (!brandFilter || brandKey(p.brand) === brandFilter) && (!category || p.category === category) && (!q || [p.name, p.brand, p.notes, p.precautions].some(x => String(x || '').toLocaleLowerCase().includes(q))) && (!['products', 'samples', 'brand'].includes(view) || !statusFilter || (statusFilter === 'unknown' ? p.status !== 'finished' && expiryInfo(p).incomplete : p.status === statusFilter)));
  selected.sort(sort === 'price-asc' ? compareProductPrice
    : sort === 'price-desc' ? (a, b) => compareProductPrice(b, a)
    : sort === 'recent' ? (a, b) => b.updatedAt.localeCompare(a.updatedAt)
    : sort === 'name' ? (a, b) => chineseProductName(a.name).localeCompare(chineseProductName(b.name), 'zh-CN') : deadlineSort);
  // Gifts stay last in either price direction; keep the existing order in each group.
  if (sort === 'price-asc' || sort === 'price-desc') {
    const isGift = p => parseCost(p.cost) === 0 && ['friend', 'promotion'].includes(parseGiftSource(p.giftSource));
    selected = [...selected.filter(p => !isGift(p)), ...selected.filter(isGift)];
  }
  // Keep the chosen sort within each group, with unfinished batch work first.
  if (bulkSourceMode) selected = [...selected.filter(canChooseSource), ...selected.filter(p => !canChooseSource(p))];
  if (bulkSourceMode && bulkEditType === 'category') selected = [...selected.filter(p => p.category === '其他'), ...selected.filter(p => p.category !== '其他')];
  visibleCollection = selected;
  for (const id of bulkSourceSelection.keys()) if (!selected.some(p => p.id === id && canChooseSource(p))) bulkSourceSelection.delete(id);
  const blank = view === 'products' && !products.some(p => productPackSize(p) === 'full') ? emptyState('正装瓶罐，等你来放好', '标记为正装的产品会显示在这里，小样在“小样专区”查看。', null) : view === 'samples' && !products.some(p => productPackSize(p) === 'sample') ? emptyState('小样专区，等你来填满', '在产品资料里将“小样 / 正装”选为小样，保存后就会自动来到这里。', null) : products.length === 0 ? emptyState() : view === 'reminders' && !query && !category ? emptyState('日期小雷达，暂时安静', '已填写的日期中，暂时没有已到期或 30 天内到期的瓶罐。日期不完整的产品仍需补充资料。', null) : view === 'finished' && !query && !category ? emptyState('空瓶档案，等你来写', '用完一瓶后，在详情里标记“已空瓶”，它就会来到这里。', null) : emptyState('没有找到符合条件的瓶罐', '换个关键词或筛选条件试试看。', null);
  return `<div class="page-heading"><div><p class="eyebrow">THE SKINCARE SHELF</p><h1 class="page-title">${view === 'brand' ? esc(resolveBrandFilter(products, brandFilter)?.name || '品牌瓶罐') : views[view]}</h1><p class="subtitle">${subtitles[view]}</p></div><div class="button-row">${bulkActions(selected)}${photoRepairButton()}<button class="button primary" data-action="add">${icon('plus')}新瓶罐报到</button></div></div>${brandFilterBanner()}${toolbar()}<div class="collection-topline"><p class="results-count">共 ${totalQuantity(selected)} 瓶${totalQuantity(selected) !== selected.length ? ` · ${selected.length} 条记录` : ''}${sort.startsWith('price-') ? ' · 固定汇率：1 AUD = 4.5 CNY' : ''}${view === 'reminders' ? ' · 提醒仅在打开网站时显示' : ''}</p>${layoutControls()}</div>${bulkSourceMode ? bulkSourceBar() : ''}${selected.length ? `<section class="product-grid collection-grid ${layoutClasses[layoutMode]}">${selected.map(productCard).join('')}</section>` : `<section class="panel">${blank}</section>`}`;
}
function render() {
  cleanupProductLayouts();
  const focusedBrand = document.activeElement?.closest('.brand-tile')?.dataset.brandKey;
  const searchFocused = document.activeElement?.id === 'search';
  const position = searchFocused ? $('#search').selectionStart : null;
  imageURLs.forEach(URL.revokeObjectURL); imageURLs = [];
  renderNav();
  $('#main').innerHTML = loadError ? `<section class="panel"><div class="empty-state"><h1>护肤台暂时没能打开</h1><p>${esc(loadError)}</p><button class="button primary" data-action="reload">重新读取</button></div></section>` : view === 'overview' ? renderOverview() : renderCollection();
  mountBrandLogoFallbacks();
  cleanupProductLayouts = mountProductLayouts($('#main'));
  if (searchFocused && $('#search')) { $('#search').focus(); try { $('#search').setSelectionRange(position, position); } catch {} }
  if (focusedBrand) [...document.querySelectorAll('.brand-tile')].find(tile => tile.dataset.brandKey === focusedBrand)?.focus({ preventScroll: true });
}
async function reload() { try { products = await listProducts(); syncBrandFilter(); loadError = ''; $('#storage-status').textContent = '保存在当前浏览器'; } catch (e) { loadError = errorMessage(e); $('#storage-status').textContent = '浏览器存储不可用'; } render(); }
let duplicatePrompt = null;
const recordFingerprint = records => JSON.stringify(records.map(({photo, originalPhoto, ...p}) => ({...p, hasPhoto: photo instanceof Blob, hasOriginal: originalPhoto instanceof Blob})).sort((a,b) => a.id.localeCompare(b.id)));
function confirmDuplicatePlan(plan) {
  if (!plan.collisions.length) return Promise.resolve(resolveProductEntries(plan, {}));
  const previousNodes = [...modal.childNodes], previousFocus = document.activeElement;
  return new Promise(resolve => {
    const restore = value => { duplicatePrompt = null; modal.replaceChildren(...previousNodes); if (previousFocus?.isConnected) previousFocus.focus({preventScroll:true}); resolve(value); };
    duplicatePrompt = { cancel: () => restore(null) };
    modal.innerHTML = `${modalHeader('这次是新增，还是重复录入？', '同一产品、规格、日期和开封状态相同，确认数量后合并到一条记录。')}<form id="duplicate-form"><div class="dialog-body"><div class="batch-list">${plan.collisions.map(entry => {
      const p = entry.product;
      return `<fieldset class="panel" data-duplicate="${entry.index}"><legend>${esc(p.brand || '')} ${esc(formatProductName(p.name))}</legend><p class="help-text">${esc(p.volume || '规格未填写')} · 有效期 ${formatDate(p.expiryDate)} · 开封日期 ${formatDate(p.openedDate)} · ${statusNames[p.status]}</p><p class="duplicate-count" data-count="${entry.index}"></p><label class="batch-ack"><input type="radio" name="duplicate-${entry.index}" value="add" required>新增数量，加到原记录里</label><label class="batch-ack"><input type="radio" name="duplicate-${entry.index}" value="keep" required>重复录入，保留原数量</label></fieldset>`;
    }).join('')}</div><p class="help-text">重复项会保留已有图片和已填写资料，补充原先空白的信息；不会另建一条。</p><p id="form-error" class="form-error" role="alert"></p></div><div class="dialog-footer"><button class="button secondary" type="button" data-action="close">返回核对</button><button class="button primary" type="submit">确认并保存</button></div></form>`;
    const form = $('#duplicate-form');
    const choices = () => Object.fromEntries(plan.collisions.flatMap(entry => { const input = form.querySelector(`input[name="duplicate-${entry.index}"]:checked`); return input ? [[entry.index,input.value]] : []; }));
    const update = () => {
      const selected = choices();
      for (const entry of plan.collisions) {
        let quantities;
        try { quantities = collisionQuantities(plan, entry.index, selected); } catch { form.querySelector(`[data-count="${entry.index}"]`).textContent = `本次录入 ${entry.incomingQuantity} 瓶，请先确认前面的相同产品。`; continue; }
        const {existingQuantity,incomingQuantity} = quantities;
        const prefix = entry.match === 'batch' ? '前面记录已有' : '原记录已有';
        form.querySelector(`[data-count="${entry.index}"]`).textContent = `${prefix} ${existingQuantity} 瓶；本次录入 ${incomingQuantity} 瓶${selected[entry.index] ? ` → 确认后共 ${selected[entry.index] === 'add' ? existingQuantity + incomingQuantity : existingQuantity} 瓶` : ''}。`;
      }
    };
    form.addEventListener('change', update); update();
    form.addEventListener('submit', e => { e.preventDefault(); try { restore(resolveProductEntries(plan, choices())); } catch(error) { setError(errorMessage(error)); } });
    $('.close-button', modal).focus();
  });
}

function openModal(html, wide = true) { editorIconPicker?.destroy(); editorIconPicker = null; modalURLs.forEach(URL.revokeObjectURL); modalURLs = []; modal.classList.toggle('wide', wide); modal.innerHTML = html; if (!modal.open) modal.showModal(); document.body.classList.add('modal-open'); }
function closeModal() { if (busy) return; if (duplicatePrompt) { duplicatePrompt.cancel(); return; } if (editingBatchIndex !== null) { editingBatchIndex = null; openBatchReview(); return; } modal.close(); }
modal.addEventListener('close', () => { if (modal.open) return; editorIconPicker?.destroy(); editorIconPicker = null; document.body.classList.remove('modal-open'); modalURLs.forEach(URL.revokeObjectURL); modalURLs = []; });
modal.addEventListener('cancel', e => { if (duplicatePrompt) { e.preventDefault(); duplicatePrompt.cancel(); } else if (busy) e.preventDefault(); else if (editingBatchIndex !== null) { e.preventDefault(); editingBatchIndex = null; openBatchReview(); } });
function modalHeader(title, subtitle = '', inline = false) { return `<div class="dialog-header"><div><h2 class="dialog-title" id="dialog-title">${title}${inline && subtitle ? helpTip(title, subtitle, 'editor-heading-help') : ''}</h2>${subtitle && !inline ? `<p class="help-text">${subtitle}</p>` : ''}</div><button class="close-button" type="button" data-action="close" aria-label="关闭" ${inline ? 'autofocus' : ''}>${icon('close')}</button></div>`; }
function field(label, name, value = '', extra = '', type = 'text', help = '') { if (help) return `<div class="field"><span class="field-heading"><label for="editor-${name}">${label}</label>${helpTip(label, help, `editor-${name}-help`)}</span><input id="editor-${name}" name="${name}" type="${type}" value="${esc(value)}" ${extra}></div>`; return `<label class="field"><span>${label}</span><input name="${name}" type="${type}" value="${esc(name === 'name' ? formatProductName(value) : value)}" ${extra}></label>`; }
function dateField(label, name, value = '') { return `<div class="field"><span class="field-heading"><label for="editor-${name}">${label}</label>${helpTip(label, '可只填年月，也可填写完整日期。只有年月的包装有效期按该月结束后到期计算。', `editor-${name}-help`)}</span><input id="editor-${name}" name="${name}" type="text" value="${esc(value)}" maxlength="16" placeholder="YYYY-MM 或 YYYY-MM-DD" autocomplete="off"></div>`; }
const monthDeadlineNote = info => info.deadline?.length === 7 ? '日期仅精确到月份，按该月结束后到期计算。' : '';
function textField(label, name, value = '', placeholder = '') { return `<label class="field full-width"><span>${label}</span><textarea name="${name}" rows="3" maxlength="12000" placeholder="${esc(placeholder)}">${esc(value)}</textarea></label>`; }
function openEditor(id, importFirst = false, batchIndex = null) {
  editingBatchIndex = batchIndex;
  editingID = id || null;
  const p = batchIndex !== null ? batchDrafts[batchIndex].product : products.find(x => x.id === id) || { status: 'unopened', category: '其他', ...(view === 'samples' ? {packSize: 'sample'} : view === 'products' ? {packSize: 'full'} : {}) };
  packSizeManual = Object.hasOwn(p, 'packSize');
  pendingPhoto = p.photo || null;
  pendingOriginalPhoto = p.originalPhoto instanceof Blob ? p.originalPhoto : null;
  editorSession++;
  pendingImageSource = { imageUrl: normalizeImageUrl(p.imageUrl) || '', imageSource: normalizeImageUrl(p.imageSource) || '' };
  failedImageRequest = normalizeImageUrl(p.retryImageUrl) ? { imageUrl: normalizeImageUrl(p.retryImageUrl), imageSource: normalizeImageUrl(p.retryImageSource) || '' } : !pendingPhoto && pendingImageSource.imageUrl ? { ...pendingImageSource } : null;
  const editorImageSource = failedImageRequest || pendingImageSource;
  openModal(`${modalHeader(batchIndex !== null ? '核对这瓶的资料' : id ? '编辑这瓶的小档案' : '新瓶罐报到', '图片和文字一起收好，保存前再核对一下。', true)}<form id="product-form"><div class="dialog-body">${batchIndex !== null && batchDrafts[batchIndex].warnings.length ? `<p class="batch-warning">${batchDrafts[batchIndex].warnings.map(esc).join(' ')}</p>` : ''}<div class="entry-grid"><div><label class="upload-zone" for="photo-input" id="photo-zone">${icon('photo')}<strong>上传产品图片</strong><span>选择已下载的产品图，或拖到这里</span><small>JPG / PNG / WebP / AVIF · 最大 15 MB</small></label><input class="sr-only" id="photo-input" type="file" accept="image/jpeg,image/png,image/webp,image/avif"><button class="text-button remove-photo" type="button" data-action="remove-photo" ${pendingPhoto ? '' : 'hidden'}>移除图片</button><button class="text-button clean-photo" type="button" data-action="clean-photo" ${pendingPhoto && !pendingOriginalPhoto ? '' : 'hidden'}>裁剪留白</button><button class="text-button restore-photo" type="button" data-action="restore-photo" ${pendingOriginalPhoto ? '' : 'hidden'}>恢复原图</button><div class="image-link-fields">${field('图片链接', 'imageUrl', editorImageSource.imageUrl, 'maxlength="8192" placeholder="粘贴官网或其他来源的图片直链"', 'url', '链接图片保存后可离线查看；离线时可直接上传图片文件。')}<button class="button secondary small" type="button" data-action="load-image">读取图片链接</button>${field('图片来源页面', 'imageSource', editorImageSource.imageSource, 'maxlength="8192" placeholder="可选，记录这张图片的出处"', 'url')}<p class="help-text" id="image-download-status" role="status"></p></div></div><div class="entry-right"><div class="text-import-box"><div class="import-title">${icon('sparkle')}接收 GPT 整理的资料${helpTip('接收 GPT 整理的资料', '支持文字、表格和 JSON。包含图片链接时会自动读取，保存后可离线查看。', 'editor-import-help')}</div><label class="sr-only" for="import-text">粘贴产品资料</label><textarea id="import-text" rows="5" placeholder="粘贴 GPT 的文字或 JSON，例如：&#10;产品名称：我的保湿面霜&#10;品牌：品牌名称&#10;开封后保质期：12M&#10;使用注意事项：包装标明的注意事项"></textarea><div class="import-actions"><button class="button secondary small" type="button" data-action="recognize">提取并填入</button><label class="button secondary small" for="text-file">上传文字</label><input id="text-file" class="sr-only" type="file" accept=".txt,.md,.json,text/plain,application/json"><button class="text-button" type="button" data-action="copy-prompt">复制 GPT 提示词</button>${batchIndex === null ? '<button class="text-button" type="button" data-action="batch-add">批量录入</button>' : ''}</div><p id="recognition-status" class="recognition-status" role="status"></p></div>${iconPickerField(p)}</div></div><div class="section-divider"><h3>瓶罐资料${helpTip('瓶罐资料', '只填名称也能先保存，日期可以之后补齐。', 'editor-fields-help')}</h3></div><div class="form-grid">${field('产品名称 *', 'name', p.name, 'required maxlength="160" placeholder="比如：那瓶快用完的保湿面霜"')}${field('品牌', 'brand', p.brand, 'maxlength="100" placeholder="瓶身上的品牌"')}<div class="spec-fields full-width"><label class="field"><span>品类</span><select name="category">${categories.map(c => `<option ${p.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>${field('容量 / 规格', 'volume', p.volume, 'maxlength="80" placeholder="例如：50 mL"')}${packSizeField(p)}</div><div class="purchase-fields full-width">${quantityField(productQuantity(p))}${field('成本', 'cost', p.cost ?? 0, 'min="0" step="0.01" inputmode="decimal"', 'number')}<label class="field"><span>币种</span><select name="currency"><option value="AUD" ${(p.currency || 'AUD') === 'AUD' ? 'selected' : ''}>AUD · 澳元</option><option value="CNY" ${p.currency === 'CNY' ? 'selected' : ''}>CNY · 人民币</option></select></label></div><div class="field full-width" id="gift-source-field"><span class="field-heading"><label for="editor-giftSource">零成本来源</label>${helpTip('零成本来源', '成本为 0 时可标注，产品卡片会显示对应图标。', 'editor-gift-help')}</span><select id="editor-giftSource" name="giftSource"><option value="" ${!p.giftSource ? 'selected' : ''}>暂未标注</option><option value="friend" ${p.giftSource === 'friend' ? 'selected' : ''} aria-label="朋友赠送">🎁</option><option value="promotion" ${p.giftSource === 'promotion' ? 'selected' : ''} aria-label="促销赠品">🛍️</option><option value="unknown" ${p.giftSource === 'unknown' ? 'selected' : ''} aria-label="忘记来源">❓</option></select></div><label class="field"><span>当前状态</span><select name="status">${Object.entries(statusNames).map(([value, name]) => `<option value="${value}" ${p.status === value ? 'selected' : ''}>${name}</option>`).join('')}</select></label>${dateField('包装有效期', 'expiryDate', p.expiryDate)}${dateField('开封日期', 'openedDate', p.openedDate)}${field('开封后使用期限（月）', 'paoMonths', p.paoMonths, 'min="1" max="60" step="1" placeholder="如瓶身 12M，填 12"', 'number')}<div class="info-box full-width" id="date-preview"></div>${textField('使用注意事项', 'precautions', p.precautions, '粘贴包装说明或 GPT 整理后已核对的注意事项。')}${textField('使用方法', 'usage', p.usage, '比如使用步骤、频率等，以产品说明为准。')}${textField('我的备注', 'notes', p.notes, '使用感受、购买记录，或想留给自己的话。')}${field('资料来源', 'source', p.source, 'maxlength="1000" placeholder="品牌官网链接 / 包装说明 / GPT 整理，待核对"')}</div><p class="form-error" id="form-error" role="alert"></p></div><div class="dialog-footer"><button class="button secondary" type="button" data-action="close">先不录了</button><button class="button primary" type="submit" id="save-product">${batchIndex !== null ? '保存到待入驻列表' : id ? '保存修改' : '让它入驻'}</button></div></form>`);
  if (pendingPhoto) renderPhoto();
  if (failedImageRequest) $('#image-download-status').textContent = pendingPhoto ? '上次替换图片未成功，当前仍保留原图。链接可手动重试，不影响保存资料。' : '当前使用默认卡通图。图片链接已保留，可点击读取重试，不影响保存资料。';
  updateDatePreview();
  updateCostFields();
  mountQuantityControl($('#product-form'));
  editorIconPicker = mountIconPicker($('#product-form'));
  $('#product-form').elements.packSize.addEventListener('change', () => { packSizeManual = true; });
  $('#product-form').addEventListener('submit', submitProduct);
  $('#product-form').addEventListener('input', e => { if (['expiryDate', 'openedDate', 'paoMonths', 'status', 'packSize'].includes(e.target.name)) updateDatePreview(); if (e.target.name === 'cost') updateCostFields(); if (['name','volume'].includes(e.target.name) && !packSizeManual) $('#product-form').elements.packSize.value = suggestPackSize(formData()); });
  $('#photo-input').addEventListener('change', e => { if (e.target.files[0]) handlePhoto(e.target.files[0]); });
  $('#text-file').addEventListener('change', async e => { const file = e.target.files[0], form = $('#product-form'), session = editorSession; if (!file || busy) return; if (file.size > 512000) return setError('文字文件请控制在 500 KB 以内，一次导入一件产品。'); try { const text = await file.text(); if (session !== editorSession || form !== $('#product-form') || busy) return; $('#import-text').value = text; await recognize(); } catch (error) { setError(errorMessage(error)); } });
  const zone = $('#photo-zone'); zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragging'); }); zone.addEventListener('dragleave', () => zone.classList.remove('dragging')); zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('dragging'); if (e.dataTransfer.files[0]) handlePhoto(e.dataTransfer.files[0]); });
  if (importFirst) $('#import-text').focus();
}
function renderPhoto() { const zone = $('#photo-zone'); zone.innerHTML = pendingPhoto ? `<img class="upload-preview" src="${objectURL(pendingPhoto, modalURLs)}" alt="待保存的产品照片"><span class="replace-photo">点击更换照片</span>` : `${icon('photo')}<strong>上传产品图片</strong><span>选择已下载的产品图，或拖到这里</span><small>最大 15 MB</small>`; $('.remove-photo', modal).hidden = !pendingPhoto; $('.restore-photo', modal).hidden = !pendingOriginalPhoto; $('.clean-photo', modal).hidden = !pendingPhoto || !!pendingOriginalPhoto; }
function clearImageSource(form = $('#product-form')) {
  pendingImageSource = { imageUrl: '', imageSource: '' }; failedImageRequest = null;
  if (form) { form.elements.imageUrl.value = ''; form.elements.imageSource.value = ''; }
}
async function handlePhoto(file) {
  if (busy) return;
  const form = $('#product-form'), session = editorSession, saveButton = $('#save-product');
  busy = true; saveButton.disabled = true;
  try {
    const prepared = await prepareProductImage(file);
    if (session !== editorSession || form !== $('#product-form')) return;
    pendingPhoto = prepared.photo; pendingOriginalPhoto = prepared.originalPhoto; clearImageSource(form); renderPhoto();
    $('#form-error').textContent = '';
    $('#image-download-status').textContent = pendingOriginalPhoto ? '已裁剪四周多余留白，保留图内像素，可恢复原图。保存后可离线查看。' : '图片已就绪，保存后可离线查看。';
  } catch (error) { if (form === $('#product-form')) setError(errorMessage(error)); }
  finally { busy = false; if (form === $('#product-form')) saveButton.disabled = false; }
}
async function cleanPhoto() {
  if (busy || !pendingPhoto) return;
  const form = $('#product-form'), session = editorSession, button = $('#save-product');
  busy = true; button.disabled = true;
  try {
    const prepared = await prepareProductImage(pendingPhoto);
    if (session !== editorSession || form !== $('#product-form')) return;
    pendingPhoto = prepared.photo; pendingOriginalPhoto = prepared.originalPhoto; renderPhoto();
    $('#image-download-status').textContent = pendingOriginalPhoto ? '已裁剪留白和多余留白，可恢复原图。保存后生效。' : '没有找到可以稳妥裁掉的边缘留白，图片已保留。';
  } catch (error) { if (form === $('#product-form')) setError(errorMessage(error)); }
  finally { busy = false; if (form === $('#product-form')) button.disabled = false; }
}
async function loadImageFromUrl() {
  if (busy) return false;
  const form = $('#product-form'), session = editorSession;
  if (!form) return false;
  const url = normalizeImageUrl(form.elements.imageUrl.value);
  const source = normalizeImageUrl(form.elements.imageSource.value);
  if (!url) { setError('请填写可访问的 HTTP 或 HTTPS 图片直链。'); return false; }
  if (source === null) { setError('图片来源页面请填写完整的 HTTP 或 HTTPS 网址，或留空。'); return false; }
  const saveButton = $('#save-product'), readButton = $('[data-action="load-image"]', form);
  busy = true; saveButton.disabled = true; readButton.disabled = true;
  form.elements.imageUrl.disabled = true; form.elements.imageSource.disabled = true;
  $('#image-download-status').textContent = '正在读取产品图片…';
  $('#form-error').textContent = '';
  try {
    const blob = await fetchProductImage(url);
    const prepared = await prepareProductImage(blob);
    if (session !== editorSession || form !== $('#product-form')) return false;
    pendingPhoto = prepared.photo; pendingOriginalPhoto = prepared.originalPhoto; pendingImageSource = { imageUrl: url, imageSource: source }; failedImageRequest = null;
    form.elements.imageUrl.value = url; form.elements.imageSource.value = source;
    renderPhoto();
    $('#image-download-status').textContent = `${pendingOriginalPhoto ? '已裁剪四周留白，可恢复原图。' : '产品图片已读取。'}保存后即可离线查看。`;
    return true;
  } catch (error) {
    if (form === $('#product-form')) {
      failedImageRequest = { imageUrl: url, imageSource: source };
      $('#image-download-status').textContent = pendingPhoto ? '新图片未读取，保存时会保留原图片。' : '图片未读取，保存时先使用默认卡通图。';
      setError(`${errorMessage(error)} 产品资料仍可直接保存，图片链接会保留供以后重试，也可以上传图片文件。`);
    }
    return false;
  } finally {
    busy = false;
    if (form === $('#product-form')) {
      saveButton.disabled = false; readButton.disabled = false;
      form.elements.imageUrl.disabled = false; form.elements.imageSource.disabled = false;
    }
  }
}
function formData() { const data = Object.fromEntries(new FormData($('#product-form'))); Object.keys(data).forEach(k => data[k] = data[k].trim()); data.name = formatProductName(data.name); for (const key of ['expiryDate', 'openedDate']) if (data[key]) data[key] = normalizeDate(data[key]) ?? data[key]; data.paoMonths = data.paoMonths ? Number(data.paoMonths) : null; data.packSize = parsePackSize(data.packSize); data.iconId = parseIconId(data.iconId); data.iconColor = parseIconColor(data.iconColor); data.quantity = parseQuantity(data.quantity); data.cost = parseCost(data.cost); data.currency = parseCurrency(data.currency); data.giftSource = data.cost === 0 ? parseGiftSource(data.giftSource) : ''; return data; }
function updateCostFields() { const input = $('#product-form').elements.cost; const field = $('#gift-source-field'); field.hidden = input.validity.badInput || parseCost(input.value) !== 0; }
function updateDatePreview() {
  const p = formData(), info = statusFor(p), preview = $('#date-preview');
  preview.hidden = productPackSize(p) === 'sample' && !info.deadline;
  if (preview.hidden) return;
  const title = info.state === 'unopened' ? `开封后 ${p.paoMonths} 个月内使用` : info.deadline ? `已知最早期限：${formatDate(info.deadline)}` : '有效期还差一点资料';
  const help = info.state === 'unopened' ? '尚未开封，开封后再记录日期并计算使用期限。' : `${info.deadline ? `依据${sourceLabel(info.source)}计算。` : '填写包装日期；已开封的产品还可以填写开封日期与月数。'}${p.status === 'unopened' ? '未开封时，不启动开封后期限计算。' : ''}${info.incomplete ? '资料尚不完整，未提供的期限不参与计算。' : ''}${monthDeadlineNote(info)}`;
  preview.innerHTML = `${icon('clock')}<div class="preview-help-heading"><strong>${title}</strong>${helpTip('期限计算', help, 'editor-preview-help')}</div>`;
}
async function recognize() {
  if (busy) return;
  const raw = $('#import-text').value;
  if (!raw.trim()) { $('#recognition-status').textContent = '先粘贴一段文字，或上传 TXT、MD、JSON 文件。'; return; }
  const parsed = parseProductText(raw), form = $('#product-form');
  // A newly supplied image URL must not inherit the preceding image's source.
  if (parsed.values.imageUrl) form.elements.imageSource.value = parsed.values.imageSource || '';
  for (const [key, value] of Object.entries(parsed.values)) { if (key === 'iconColor') continue; if (key === 'packSize' && !value && packSizeManual) continue; if (form.elements[key]) form.elements[key].value = value ?? ''; }
  if (parsed.values.packSize) packSizeManual = true;
  else if (!packSizeManual) form.elements.packSize.value = suggestPackSize(formData());
  updateDatePreview(); updateCostFields(); editorIconPicker?.refresh();
  $('#recognition-status').textContent = parsed.recognized.length ? `已提取 ${parsed.recognized.length} 项，填入表单。请核对后保存。${parsed.warnings.length ? ' ' + parsed.warnings.join(' ') : ''}` : `没有找到可提取的字段。可以使用“产品名称：…”这样的格式，或直接填写表单。${parsed.warnings.join(' ')}`;
  if (parsed.values.imageUrl) await loadImageFromUrl();
}
function validateProduct(data) {
  if (!data.name?.trim()) return '给这瓶取个名字再保存吧。';
  if (data.packSize === null) return ('请选择小样、正装或未标记。');
  if (data.iconId === null || parseIconId(data.iconId) === null) return '卡通缩略图请选择 A1–A8、B1–B8、C1，或跟随品类。';
  if (data.iconColor === null || parseIconColor(data.iconColor) === null) return '卡通颜色请选择有效颜色或恢复原色。';
  if (data.quantity === null) return ('数量请填写 1–9999 的整数。');
  if (data.cost === null) return ('成本请填写非负金额，最多保留两位小数。');
  if (data.currency === null) return ('币种请选择 AUD 或 CNY。');
  if (data.giftSource === null) return ('请选择有效的零成本来源。');
  const limits = { name: [160, '产品名称'], brand: [100, '品牌'], volume: [80, '容量'], source: [1000, '资料来源'], precautions: [12000, '注意事项'], usage: [12000, '使用方法'], notes: [12000, '备注'] };
  for (const [key, [max, label]] of Object.entries(limits)) if ((data[key] || '').length > max) return (`${label}超过 ${max} 字，请精简后保存。`);
  for (const key of ['expiryDate', 'openedDate']) if (data[key] && !normalizeDate(data[key])) return `${key === 'expiryDate' ? '包装有效期' : '开封日期'}请填写有效年月或日期，例如 2028-08 或 2028-08-15。`;
  if (data.openedDate && data.openedDate > todayLocal()) return ('开封日期不能晚于今天。');
  if (data.status === 'unopened' && data.openedDate) return ('已经填写开封日期，请将状态改为“使用中”或清空开封日期。');
  return '';
}
async function submitProduct(e) {
  e.preventDefault(); if (busy) return;
  const data = formData(); if (!data.name) return setError('给这瓶取个名字再保存吧。');
  const validationError = validateProduct(data); if (validationError) return setError(validationError);
  const imageUrl = normalizeImageUrl(data.imageUrl), imageSource = normalizeImageUrl(data.imageSource);
  if (imageUrl === null || imageSource === null) return setError('图片链接和来源页面请使用完整的 HTTP 或 HTTPS 网址，或留空。');
  const failedImage = failedImageRequest?.imageUrl === imageUrl;
  const keepsPreparedImage = editingBatchIndex !== null && batchUsesLocalImages && imageUrl === pendingImageSource.imageUrl;
  if (imageUrl && (imageUrl !== pendingImageSource.imageUrl || !pendingPhoto) && !failedImage && !keepsPreparedImage) {
    await loadImageFromUrl();
    // Re-read edited fields after the request. Failed URLs are remembered in this
    // editor, so saving proceeds once with the original/default picture.
    return submitProduct(e);
  }
  if (pendingPhoto && imageUrl === pendingImageSource.imageUrl && !failedImage) pendingImageSource.imageSource = imageSource;
  Object.assign(data, pendingPhoto ? pendingImageSource : { imageUrl, imageSource }, {
    retryImageUrl: pendingPhoto && failedImage && imageUrl !== pendingImageSource.imageUrl ? imageUrl : '',
    retryImageSource: pendingPhoto && failedImage && imageUrl !== pendingImageSource.imageUrl ? imageSource : '',
  });
  const old = editingBatchIndex !== null ? batchDrafts[editingBatchIndex].product : products.find(p => p.id === editingID), now = new Date().toISOString();
  const product = { ...data, id: old?.id || crypto.randomUUID(), photo: pendingPhoto, originalPhoto: pendingOriginalPhoto, imageProcessing: 'crop-v1', imageMatchNote: pendingPhoto && old?.photo === pendingPhoto ? old.imageMatchNote || '' : '', createdAt: old?.createdAt || now, updatedAt: now };
  if (editingBatchIndex !== null) { batchDrafts[editingBatchIndex].product = product; batchDrafts[editingBatchIndex].warnings = []; editingBatchIndex = null; openBatchReview(); return; }
  let recordToSave = product;
  if (!old) {
    try {
      busy = true; const existing = await listProducts(); busy = false;
      const resolved = await confirmDuplicatePlan(planProductEntries([product], existing));
      if (!resolved) return;
      busy = true;
      if (recordFingerprint(existing) !== recordFingerprint(await listProducts())) throw new Error('产品记录刚刚发生变化，请再点一次保存，核对最新数量。');
      recordToSave = {...resolved.products[0], updatedAt: new Date().toISOString()};
    } catch(error) { busy = false; setError(errorMessage(error)); return; }
  }
  busy = true; $('#save-product').disabled = true; $('#save-product').textContent = '正在保存…';
  try { await saveProduct(recordToSave); busy = false; closeModal(); await reload(); notify(failedImage ? `资料已保存，${pendingPhoto ? '保留原图片' : '先使用默认卡通图'}，以后可以补图。` : old ? '这瓶的档案更新好啦。' : recordToSave.id !== product.id ? '已合并到原记录，数量按你的选择处理。' : '新瓶罐已入驻，资料保存在当前浏览器。'); } catch (error) { setError(errorMessage(error)); } finally { busy = false; if ($('#save-product')) { $('#save-product').disabled = false; $('#save-product').textContent = old ? '保存修改' : '让它入驻'; } }
}
function imageSourceSection(p) {
  if (!p.photo) return '';
  const links = [[normalizeImageUrl(p.imageSource), '来源网页'], [normalizeImageUrl(p.imageUrl), '原图链接']]
    .filter(([url]) => url)
    .map(([url, label]) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`).join('');
  return links || p.imageMatchNote ? `<section class="detail-section"><h3>图片来源</h3>${p.imageMatchNote ? `<p>${esc(p.imageMatchNote)}</p>` : ''}<p class="image-source-links">${links}</p></section>` : '';
}
function dateDetailRows(p, info) {
  const sample = productPackSize(p) === 'sample';
  const rows = [
    ['已知最早期限', info.state === 'unopened' ? '开封后起算' : formatDate(info.deadline), !!info.deadline],
    ['包装有效期', info.state === 'unopened' ? '未标注' : formatDate(p.expiryDate), !!p.expiryDate],
    ['开封日期', p.status === 'unopened' ? '尚未开封' : formatDate(p.openedDate), !!p.openedDate],
    ['开封后期限', p.paoMonths ? `${p.paoMonths} 个月` : '待补充', !!p.paoMonths],
  ];
  const deadlineHelp = `${info.deadline ? `期限依据：${sourceLabel(info.source)}。` : ''}${info.state === 'unopened' ? '开封后再记录日期并计算使用期限。' : info.incomplete ? '资料不完整，当前计算仅包含已知期限。' : '按已知期限提醒；两种期限都有时取较早日期。'}${monthDeadlineNote(info)}`;
  const packageHelp = `包装上标注的有效期，不是生产日期。${p.expiryDate?.length === 7 ? '日期仅精确到月份，按该月结束后到期计算。' : '有具体日期时，按记录的日期计算。'}`;
  return rows.filter(row => !sample || row[2]).map(([label, value], index) => {
    const help = label === '已知最早期限' ? deadlineHelp : label === '包装有效期' ? packageHelp : '';
    const helpID = `detail-date-help-${index}`;
    return `<div><dt${help ? ' class="date-help-label"' : ''}>${label}${help ? `<button type="button" class="date-help-trigger" aria-label="${label}说明" aria-describedby="${helpID}">?</button><span class="date-help-tooltip" id="${helpID}" role="tooltip">${esc(help)}</span>` : ''}</dt><dd>${esc(value)}</dd></div>`;
  }).join('');
}
function openDetail(id) {
  const p = products.find(p => p.id === id); if (!p) return;
  const info = statusFor(p);
  openModal(`${modalHeader(esc(formatProductName(p.name)), esc(p.brand || '品牌待补充'))}<div class="dialog-body"><div class="detail-grid"><div class="detail-photo" id="detail-photo"></div><div class="detail-fields">${info.text ? `<span class="status-badge ${info.state}">${esc(info.text)}</span>` : ''}<p class="detail-category">${esc(p.category)}${p.volume ? ` · ${esc(p.volume)}` : ''} · ${statusNames[p.status]}</p><dl class="date-details">${productQuantity(p) > 1 ? `<div><dt>数量</dt><dd>×${productQuantity(p)}</dd></div>` : ''}<div><dt class="sr-only">成本</dt><dd title="${esc(formatCost(p))}">${esc(costLabel(p))}</dd></div>${dateDetailRows(p, info)}</dl></div></div>${info.state === 'expired' ? '<div class="warning-box">已超过记录中的使用期限，请核对包装说明。</div>' : ''}<section class="detail-section"><h3>使用注意事项</h3><p class="preserve-text">${esc(p.precautions || '还没有填写。可以从包装说明或已核对的 GPT 资料中补充。')}</p></section><section class="detail-section"><h3>使用方法</h3><p class="preserve-text">${esc(p.usage || '待补充')}</p></section>${p.notes ? `<section class="detail-section"><h3>我的备注</h3><p class="preserve-text">${esc(p.notes)}</p></section>` : ''}${imageSourceSection(p)}<section class="detail-section"><h3>资料来源</h3><p class="preserve-text">${esc(p.source || '未记录来源')}</p></section><p class="form-error" id="form-error" role="alert"></p></div><div class="dialog-footer split"><button class="text-button delete-button" data-action="delete" data-id="${esc(p.id)}">删除这瓶</button><div class="button-row">${p.status === 'unopened' ? `<button class="button secondary" data-action="open-today" data-id="${esc(p.id)}">${productQuantity(p) > 1 ? '全部记录今天开封' : '今天开封'}</button>` : ''}${p.status !== 'finished' ? `<button class="button secondary" data-action="finish" data-id="${esc(p.id)}">${productQuantity(p) > 1 ? '全部标记已空瓶' : '标记已空瓶'}</button>` : ''}<button class="button primary" data-action="edit" data-id="${esc(p.id)}">编辑资料</button></div></div>`);
  $('#detail-photo').innerHTML = p.photo ? `<img src="${objectURL(p.photo, modalURLs)}" alt="${esc(formatProductName(p.name))}的照片">` : productIllustration(p);
}
async function changeStatus(id, status) { const p = products.find(p => p.id === id); if (!p || busy) return; busy = true; try { await saveProduct({ ...p, status, ...(status === 'opened' ? { openedDate: todayLocal() } : {}), updatedAt: new Date().toISOString() }); await reload(); busy = false; openDetail(id); notify(status === 'finished' ? '认真用完一瓶，空瓶档案已收好。' : '已记录今天开封，开始计算开封后的期限。'); } catch (e) { setError(errorMessage(e)); } finally { busy = false; } }
function confirmDelete(id) { const p = products.find(p => p.id === id); if (!p) return; openModal(`${modalHeader('删除这瓶的档案？')}<div class="dialog-body"><p>将删除「${esc(formatProductName(p.name))}」及照片。删除后无法在网站中恢复；如果只是用完了，可以标记为已空瓶。</p><p class="form-error" id="form-error" role="alert"></p></div><div class="dialog-footer"><button class="button secondary" data-action="detail" data-id="${esc(id)}">保留档案</button><button class="button danger" data-action="confirm-delete" data-id="${esc(id)}">确认删除</button></div>`, false); }

async function copyPrompt() {
  try { await navigator.clipboard.writeText(gptPrompt); notify('提示词已复制，带着产品照片或名称发给 GPT，让它查资料和产品图。'); }
  catch {
    if ($('#product-form')) {
      let fallback = $('#prompt-fallback');
      if (!fallback) { fallback = document.createElement('div'); fallback.id = 'prompt-fallback'; fallback.innerHTML = `<p class="help-text">浏览器未允许自动复制，请手动复制下面的提示词。当前输入已保留。</p><textarea class="prompt-text" id="prompt-copy" rows="8" readonly>${esc(gptPrompt)}</textarea>`; $('.text-import-box').append(fallback); }
    } else openModal(`${modalHeader('给 GPT 的整理提示词')}<div class="dialog-body"><p>复制下面的文字，和产品照片或名称一起发给 GPT，请它搜索产品图。</p><textarea class="prompt-text" id="prompt-copy" rows="16" readonly>${esc(gptPrompt)}</textarea></div><div class="dialog-footer"><button class="button primary" data-action="close">完成</button></div>`);
    $('#prompt-copy').select(); $('#prompt-copy').scrollIntoView({ block: 'nearest' });
  }
}
function openBatchInput() {
  openModal(`${modalHeader('一批瓶罐，一起入驻', '粘贴或上传 GPT 整理的多产品资料，先核对，再保存。')}<div class="dialog-body"><label class="field"><span>产品资料</span><textarea id="batch-text" rows="12" maxlength="1000000" placeholder='粘贴 JSON 数组，例如：[{"name":"保湿面霜","volume":"50 mL"},{"name":"精华小样","volume":"5 mL"}]'>${esc(batchSource)}</textarea></label><div class="import-actions"><label class="button secondary small" for="batch-file">上传文字文件</label><input id="batch-file" class="sr-only" type="file" accept=".json,.txt,.md"><button class="text-button" data-action="copy-prompt">复制 GPT 提示词</button></div><p class="help-text">支持 JSON 数组、连续粘贴的多个 JSON 对象，或用 --- 分开的产品文字。每批最多 100 条。相同产品的多瓶可填写数量；日期或开封状态不同请分开记录。</p><p class="form-error" id="form-error" role="alert"></p></div><div class="dialog-footer">${batchDrafts.length ? '<button class="button secondary" data-action="batch-review">返回核对列表</button>' : '<button class="button secondary" data-action="close">先不录了</button>'}<button class="button primary" data-action="batch-parse">提取并核对</button></div>`);
  const input = $('#batch-file');
  input.addEventListener('change', async () => {
    const file = input.files[0]; if (!file) return;
    if (file.size > 1000000) return setError('文字文件请控制在 1 MB 以内。');
    try { const text = await file.text(); if (input !== $('#batch-file')) return; $('#batch-text').value = text; parseBatchInput(); } catch (error) { if (input === $('#batch-file')) setError(errorMessage(error)); }
  });
}
function parseBatchInput() {
  batchSource = $('#batch-text').value;
  if (batchDrafts.length && batchSource === batchParsedSource) { openBatchReview(); return; }
  const result = parseBatchProductText(batchSource);
  if (result.warnings.length || !result.items.length) return setError(result.warnings.join(' ') || '没有找到产品资料。');
  if (batchDrafts.length) {
    batchReplacement = result;
    openModal(`${modalHeader('用新资料替换待录入列表？')}<div class="dialog-body"><p>当前 ${batchDrafts.length} 条待录入记录及其修改、图片将被新资料替换。已经保存的产品不受影响。</p></div><div class="dialog-footer"><button class="button secondary" data-action="batch-review">保留当前列表</button><button class="button primary" data-action="batch-replace">替换待录入列表</button></div>`, false); return;
  }
  applyBatchResult(result);
}
function applyBatchResult(result, { photos = [], localImages = false } = {}) {
  batchParsedSource = batchSource; batchReplacement = null;
  batchUsesLocalImages = localImages;
  const now = new Date().toISOString();
  batchDrafts = result.items.map((item, index) => {
    const product = { name: '', brand: '', category: '其他', volume: '', quantity: 1, cost: 0, currency: 'AUD', giftSource: '', status: 'unopened', expiryDate: '', openedDate: '', paoMonths: null, precautions: '', usage: '', notes: '', source: '', imageUrl: '', imageSource: '', ...item.values, id: crypto.randomUUID(), photo: photos[index] instanceof Blob ? photos[index] : null, originalPhoto: null, createdAt: now, updatedAt: now };
    product.packSize = product.packSize || suggestPackSize(product);
    if (product.cost > 0) product.giftSource = '';
    return { product, warnings: [...item.warnings] };
  });
  openBatchReview();
}
function openBatchReview(message = '') {
  const warnings = batchDrafts.some(item => item.warnings.length);
  openModal(`${modalHeader('核对这批瓶罐', `${batchDrafts.length} 条记录 · 共 ${totalQuantity(batchDrafts.map(item => item.product))} 瓶，保存前可以逐条修改。`)}<div class="dialog-body"><div class="batch-list">${batchDrafts.map(({product:p,warnings}, index) => `<article class="batch-row"><div class="batch-thumb">${p.photo ? `<img data-batch-photo="${index}" alt="${esc(formatProductName(p.name))}">` : productIllustration(p)}</div><div class="batch-copy"><strong>${esc(formatProductName(p.name) || '名称待填写')}${quantityBadge(p)}</strong><p>${esc(p.brand || '品牌待补充')} · ${esc(p.volume || '容量待补充')} · ${packSizeNames[productPackSize(p)]}</p><p>${esc(costLabel(p))} · ${statusNames[p.status]} · ${expiryInfo(p).state === 'unopened' ? `开封后 ${p.paoMonths} 个月` : (productPackSize(p) === 'sample' && !expiryInfo(p).deadline ? '' : formatDate(expiryInfo(p).deadline))}</p><small>${p.photo ? '图片已就绪' : batchUsesLocalImages ? '先使用卡通图案，之后可以补图' : p.imageUrl ? '保存时下载图片，下载后可离线查看' : '未提供图片，使用卡通图案'}</small>${warnings.length ? `<p class="batch-warning">${warnings.map(esc).join(' ')}</p>` : ''}</div><div class="batch-row-actions"><button class="button secondary small" data-action="batch-edit" data-index="${index}">核对 / 编辑</button><button class="text-button" data-action="batch-remove" data-index="${index}" aria-label="移除第 ${index + 1} 条">移除</button></div></article>`).join('') || '<p>这批记录已全部移除，可以返回重新提取。</p>'}</div>${warnings ? '<label class="batch-ack"><input type="checkbox" id="batch-ack">我已核对各条提示，接受未识别字段暂时留空或使用显示的默认值。</label>' : ''}<p class="help-text">同款、规格、日期和开封状态相同时，保存前会提示已有数量，由你确认是新增还是重复录入。图片读取失败也会保存产品资料，先使用默认卡通图，以后可以补图。</p><p class="form-error" id="form-error" role="alert">${esc(message)}</p><p id="batch-progress" role="status"></p></div><div class="dialog-footer"><button class="button secondary" data-action="batch-back">返回资料</button><button class="button secondary" data-action="batch-stop" hidden>停止，稍后再试</button><button class="button primary" data-action="batch-save" ${batchDrafts.length ? '' : 'disabled'}>保存全部 ${batchDrafts.length} 条</button></div>`);
  for (const img of modal.querySelectorAll('[data-batch-photo]')) img.src = objectURL(batchDrafts[Number(img.dataset.batchPhoto)].product.photo, modalURLs);
}
async function saveBatch() {
  if (!batchDrafts.length || busy) return;
  if ($('#batch-ack') && !$('#batch-ack').checked) return setError('请先核对各条提示，编辑修正或勾选确认后再保存。');
  for (const [index, item] of batchDrafts.entries()) {
    const error = validateProduct(item.product);
    if (error) return setError(`第 ${index + 1} 条：${error} 点击“核对 / 编辑”修正后再保存。`);
  }
  let resolved, existing;
  try {
    busy = true; existing = await listProducts(); busy = false;
    resolved = await confirmDuplicatePlan(planProductEntries(batchDrafts.map(item => item.product), existing));
    if (!resolved) return;
  } catch(error) { busy = false; setError(errorMessage(error)); return; }
  busy = true; batchAbort = new AbortController();
  const signal = batchAbort.signal, failed = [];
  const controls = [...modal.querySelectorAll('button,input')]; controls.forEach(node => node.disabled = true);
  const stop = $('[data-action="batch-stop"]'); stop.hidden = false; stop.disabled = false;
  try {
    for (const [index, p] of resolved.products.entries()) {
      if (signal.aborted) throw new DOMException('已停止读取，这批资料还在，尚未保存。', 'AbortError');
      if (!p.photo && batchUsesLocalImages) { failed.push(`第 ${index + 1} 条图片未就绪`); continue; }
      if (!p.photo && p.imageUrl) {
        $('#batch-progress').textContent = `正在读取第 ${index + 1} / ${resolved.products.length} 条的图片：${p.name}`;
        try { const prepared = await prepareProductImage(await fetchProductImage(p.imageUrl, {signal})); p.photo = prepared.photo; p.originalPhoto = prepared.originalPhoto; p.imageProcessing = 'crop-v1'; }
        catch (error) { if (signal.aborted) throw new DOMException('已停止读取，这批资料还在，尚未保存。', 'AbortError'); failed.push(`第 ${index + 1} 条「${p.name}」：${errorMessage(error)}`); }
      }
    }
    if (signal.aborted) throw new DOMException('已停止读取，这批资料还在，尚未保存。', 'AbortError');
    stop.disabled = true;
    $('#batch-progress').textContent = '正在保存全部记录…';
    if (recordFingerprint(existing) !== recordFingerprint(await listProducts())) throw new Error('产品记录刚刚发生变化，请重新保存并核对最新数量。');
    const count = resolved.products.length;
    const records = resolved.products.map(product => ({...product, updatedAt: new Date().toISOString()}));
    await mergeProducts(records);
    batchDrafts = []; batchSource = ''; busy = false; closeModal(); await reload(); notify(`已保存 ${count} 条记录（新增 ${resolved.newCount} 条，合并到已有 ${resolved.existingCount} 条）。${failed.length ? `其中 ${failed.length} 条图片未读取，先使用默认卡通图，以后可以补图。` : '图片和资料都留在当前浏览器。'}`);
  } catch (error) { openBatchReview(errorMessage(error)); }
  finally { busy = false; batchAbort = null; }
}

function openBackup() { openModal(`${modalHeader('数据与备份', '给瓶瓶罐罐的档案，再留一份。')}<div class="dialog-body"><div class="info-box">${icon('archive')}<div><strong>数据保存在当前浏览器</strong><p>包含图片和文字，共 ${totalQuantity(products)} 瓶（${products.length} 条记录）。更换浏览器、清除网站数据或使用隐私模式，可能导致记录不可用。跨设备搬家请导出再导入。</p></div></div><section class="backup-option"><h3>导出完整备份</h3><p>下载包含照片、日期和文字的 JSON 文件。</p><button class="button primary" data-action="export">${icon('archive')}导出备份</button></section><section class="backup-option"><h3>导入备份</h3><p>合并备份中的记录。相同编号的瓶罐将以备份内容为准，导入前会显示数量供你确认。</p><label class="button secondary" for="backup-input">选择备份文件</label><input class="sr-only" id="backup-input" type="file" accept=".json,application/json"></section><p class="form-error" id="form-error" role="alert"></p></div><div class="dialog-footer"><button class="button secondary" data-action="close">收好啦</button></div>`); $('#backup-input').addEventListener('change', e => { if (e.target.files[0]) readBackup(e.target.files[0]); }); }
async function exportBackup() { if (busy) return; busy = true; try { const records = await Promise.all(products.map(async p => { const { photo, originalPhoto, ...rest } = p; return { ...rest, photoDataURL: photo ? await blobDataURL(photo) : null, originalPhotoDataURL: originalPhoto instanceof Blob ? await blobDataURL(originalPhoto) : null }; })); const blob = new Blob([JSON.stringify({ format: 'skincare-backup', version: 1, exportedAt: new Date().toISOString(), products: records }, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `瓶瓶罐罐备份-${todayLocal()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); notify('备份已生成，请在浏览器下载中查看。'); } catch (e) { setError(errorMessage(e)); } finally { busy = false; } }
let pendingImport = [];
async function readBackup(file) {
  if (busy) return; busy = true;
  try {
    if (file.size > 100 * 1024 * 1024) throw new Error('备份超过 100 MB，暂时无法导入。');
    const data = JSON.parse(await file.text());
    if (data.format !== 'skincare-backup' || data.version !== 1 || !Array.isArray(data.products)) throw new Error('这不是本网站导出的备份。GPT 的文字或 JSON 请在“新瓶罐报到”里导入。');
    if (data.products.length > 2000) throw new Error('单次备份最多支持 2000 条记录。');
    const ids = new Set();
    pendingImport = await Promise.all(data.products.map(async p => {
      if (!p || typeof p.id !== 'string' || p.id.length > 100 || !p.id || ids.has(p.id) || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 160 || !Object.hasOwn(statusNames, p.status) || !categories.includes(p.category)) throw new Error('备份中存在无效或重复的产品记录，未导入任何数据。');
      ids.add(p.id);
      const clean = { id: p.id, status: p.status, category: p.category, iconId: parseIconId(p.iconId), iconColor: parseIconColor(p.iconColor) };
      if (clean.iconId === null) throw new Error('备份中的卡通缩略图编号无效，请使用 A1–A8、B1–B8、C1 或留空。');
      if (clean.iconColor === null) throw new Error('备份中的卡通颜色无效，请使用六位十六进制颜色（如 #aabbcc）或留空。');
      for (const key of ['name', 'brand', 'volume', 'expiryDate', 'openedDate', 'precautions', 'usage', 'notes', 'source', 'imageUrl', 'imageSource', 'retryImageUrl', 'retryImageSource', 'imageMatchNote']) { if (p[key] != null && typeof p[key] !== 'string') throw new Error('备份中有格式不正确的文字字段。'); clean[key] = p[key] || ''; if (clean[key].length > 12000) throw new Error('备份中的文字字段过长。'); }
      for (const key of ['expiryDate', 'openedDate']) { if (clean[key]) { const parsed = parseProductText(JSON.stringify({ [key]: clean[key] })); if (parsed.values[key] !== clean[key]) throw new Error('备份中有无效日期，请检查文件。'); } }
      if (p.paoMonths != null && (!Number.isInteger(p.paoMonths) || p.paoMonths < 1 || p.paoMonths > 60)) throw new Error('备份中有无效的开封后期限。');
      for (const key of ['imageUrl', 'imageSource', 'retryImageUrl', 'retryImageSource']) {
        const value = normalizeImageUrl(clean[key]);
        if (value === null) throw new Error('备份中的图片链接或来源网址无效，未导入任何数据。');
        clean[key] = value;
      }
      clean.paoMonths = p.paoMonths ?? null;
      clean.packSize = Object.hasOwn(p, 'packSize') ? parsePackSize(p.packSize) : productPackSize(p);
      if (clean.packSize === null) throw new Error('备份中有无效的小样／正装标记。');
      clean.quantity = parseQuantity(p.quantity);
      if (clean.quantity === null) throw new Error('备份中有无效数量，请填写 1–9999 的整数。');
      clean.cost = parseCost(p.cost); clean.currency = parseCurrency(p.currency);
      if (clean.cost === null) throw new Error('备份中有无效成本，请填写非负金额，最多两位小数。');
      if (clean.currency === null) throw new Error('备份中有不支持的币种，仅支持 AUD 和 CNY。');
      const giftSource = parseGiftSource(p.giftSource);
      if (giftSource === null) throw new Error('备份中有无效的零成本来源。');
      clean.giftSource = clean.cost === 0 ? giftSource : '';
      const now = new Date().toISOString();
      clean.createdAt = typeof p.createdAt === 'string' && Number.isFinite(Date.parse(p.createdAt)) ? new Date(p.createdAt).toISOString() : now;
      clean.updatedAt = typeof p.updatedAt === 'string' && Number.isFinite(Date.parse(p.updatedAt)) ? new Date(p.updatedAt).toISOString() : now;
      clean.photo = null;
      if (p.photoDataURL) { if (typeof p.photoDataURL !== 'string' || !/^data:image\/(png|jpeg|webp|avif);base64,[A-Za-z0-9+/=]+$/.test(p.photoDataURL) || p.photoDataURL.length > 20 * 1024 * 1024) throw new Error('备份中的图片格式不受支持。'); const res = await fetch(p.photoDataURL); clean.photo = await prepareImage(await res.blob()); }
      clean.originalPhoto = null;
      if (p.originalPhotoDataURL && clean.photo) { if (typeof p.originalPhotoDataURL !== 'string' || !/^data:image\/(png|jpeg|webp|avif);base64,[A-Za-z0-9+/=]+$/.test(p.originalPhotoDataURL) || p.originalPhotoDataURL.length > 20 * 1024 * 1024) throw new Error('备份中的原图格式不受支持。'); const res = await fetch(p.originalPhotoDataURL); clean.originalPhoto = await prepareImage(await res.blob()); }
      clean.imageProcessing = p.imageProcessing === 'crop-v1' ? 'crop-v1' : '';
      // No-photo records keep their image links so default artwork can be replaced later.
      return clean;
    }));
    const collisions = pendingImport.filter(p => products.some(x => x.id === p.id)).length;
    openModal(`${modalHeader('确认导入备份')}<div class="dialog-body"><p>即将导入 <strong>${pendingImport.length}</strong> 条记录，其中 <strong>${collisions}</strong> 条会覆盖当前同编号的档案。其余当前记录会保留。</p><p class="form-error" id="form-error" role="alert"></p></div><div class="dialog-footer"><button class="button secondary" data-action="backup">取消</button><button class="button primary" data-action="confirm-import">确认导入</button></div>`, false);
  } catch (e) { pendingImport = []; setError(errorMessage(e)); } finally { busy = false; }
}
async function confirmImport() { if (busy) return; busy = true; try { await mergeProducts(pendingImport); const count = pendingImport.length; pendingImport = []; busy = false; closeModal(); await reload(); notify(`已导入 ${count} 条记录，瓶罐档案接收完成。`); } catch (e) { setError(errorMessage(e)); } finally { busy = false; } }

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const menu = document.querySelector('.bulk-actions[open]');
  if (menu) { menu.open = false; menu.querySelector('summary').focus(); event.preventDefault(); }
});
document.addEventListener('focusin', event => {
  const menu = document.querySelector('.bulk-actions[open]');
  if (menu && !menu.contains(event.target)) menu.open = false;
});
document.addEventListener('click', async event => {
  const menu = document.querySelector('.bulk-actions[open]');
  if (menu && (!menu.contains(event.target) || event.target.closest('.bulk-actions-options button'))) menu.open = false;
  if (event.target.closest('#navigation a')) statusFilter = '';
  const button = event.target.closest('[data-action]'); if (!button) return;
  const { action, id } = button.dataset;
  if (action === 'batch-stop') { batchAbort?.abort(); return; }
  if (busy) return;
  if (action === 'bulk-category-start') { bulkEditType='category';bulkSourceMode=true;bulkSourceChoice='';clearBulkSourceSelection();render();$('[data-action="bulk-source-all"]')?.focus(); }
  else if (action === 'bulk-sample-start') { bulkEditType = 'sample'; bulkSourceMode = true; bulkSourceChoice = ''; clearBulkSourceSelection(); render(); $('[data-action="bulk-source-all"]')?.focus(); }
  else if (action === 'bulk-source-start') { bulkEditType = 'source'; bulkSourceMode = true; bulkSourceChoice = ''; clearBulkSourceSelection(); render(); $('[data-action="bulk-source-all"]')?.focus(); }
  else if (action === 'bulk-source-exit') { exitBulkSource(); render(); $('[data-bulk-actions-trigger]')?.focus(); }
  else if (action === 'bulk-source-toggle') chooseBulkSourceProduct(id, !bulkSourceSelection.has(id));
  else if (action === 'bulk-source-all') { visibleCollection.filter(canChooseSource).forEach(p => bulkSourceSelection.set(p.id, p)); bulkSourceMessage = ''; refreshBulkSourceUI(); $('[data-action="bulk-source-all"]')?.focus(); }
  else if (action === 'bulk-source-clear') { clearBulkSourceSelection(); refreshBulkSourceUI(); $('[data-action="bulk-source-all"]')?.focus(); }
  else if (action === 'bulk-source-choice') { if (Object.hasOwn(giftLabels, button.dataset.value)) { bulkSourceChoice = button.dataset.value; refreshBulkSourceUI(); $(`[data-action="bulk-source-choice"][data-value="${bulkSourceChoice}"]`)?.focus(); } }
  else if (action === 'bulk-source-apply') await applyBulkSource();
  else if (action === 'bulk-sample-apply') await applyBulkSamples();
  else if (action === 'bulk-category-apply') await applyBulkCategories();
  else if (action === 'repair-photos') await repairPhotos();
  else if (action === 'batch-add') { if (editingBatchIndex !== null) { editingBatchIndex = null; openBatchReview(); return; } batchSource = $('#import-text')?.value || ''; batchDrafts = []; batchParsedSource = ''; batchReplacement = null; openBatchInput(); }
  else if (action === 'batch-review') openBatchReview();
  else if (action === 'batch-replace' && batchReplacement) applyBatchResult(batchReplacement);
  else if (action === 'batch-parse') parseBatchInput();
  else if (action === 'batch-edit') openEditor(null, false, Number(button.dataset.index));
  else if (action === 'batch-remove') { batchDrafts.splice(Number(button.dataset.index), 1); openBatchReview(); }
  else if (action === 'batch-save') saveBatch();
  else if (action === 'batch-back') openBatchInput();
  else if (action === 'add') openEditor();
  else if (action === 'import-text') openEditor(null, true);
  else if (action === 'edit') openEditor(id);
  else if (action === 'detail') openDetail(id);
  else if (action === 'close') closeModal();
  else if (action === 'recognize') recognize();
  else if (action === 'load-image') loadImageFromUrl();
  else if (action === 'clean-photo') cleanPhoto();
  else if (action === 'restore-photo') { if (pendingOriginalPhoto) { pendingPhoto = pendingOriginalPhoto; pendingOriginalPhoto = null; renderPhoto(); $('#image-download-status').textContent = '已恢复原图，保存后生效。'; } }
  else if (action === 'remove-photo') { pendingPhoto = null; pendingOriginalPhoto = null; clearImageSource(); $('#photo-input').value = ''; $('#image-download-status').textContent = '图片已移除，可以上传文件或读取图片链接。'; renderPhoto(); }
  else if (action === 'copy-prompt') copyPrompt();
  else if (action === 'backup') openBackup();
  else if (action === 'export') exportBackup();
  else if (action === 'confirm-import') confirmImport();
  else if (action === 'open-today') changeStatus(id, 'opened');
  else if (action === 'finish') changeStatus(id, 'finished');
  else if (action === 'delete') confirmDelete(id);
  else if (action === 'confirm-delete') { busy = true; try { await deleteProduct(id); busy = false; closeModal(); await reload(); notify('这瓶的档案已删除。'); } catch (e) { setError(errorMessage(e)); } finally { busy = false; } }
  else if (action === 'navigate') { exitBulkSource(); brandFilter = ''; statusFilter = button.dataset.filter || ''; query = ''; category = ''; if (location.hash === `#${button.dataset.view}`) render(); else location.hash = button.dataset.view; }
  else if (action === 'layout') { if (!Object.hasOwn(layoutClasses, button.dataset.value)) return; layoutMode = button.dataset.value; try { localStorage.setItem('skincare-layout', layoutMode); } catch {} render(); $(`[data-action="layout"][data-value="${layoutMode}"]`)?.focus({ preventScroll: true }); }
  else if (action === 'filter') { clearBulkSourceSelection(); statusFilter = button.dataset.value; render(); }
  else if (action === 'reload') reload();
});
document.addEventListener('change', event => {
  if (event.target.id==='bulk-category-choice' && bulkEditType==='category' && !busy) {bulkSourceChoice=event.target.value;refreshBulkSourceUI();$('#bulk-category-choice')?.focus();}
  if (event.target.matches('[data-bulk-source-id]')) chooseBulkSourceProduct(event.target.dataset.bulkSourceId, event.target.checked);
});
let composingSearch = false;
document.addEventListener('compositionstart', e => { if (e.target.id === 'search') composingSearch = true; });
document.addEventListener('compositionend', e => { if (e.target.id === 'search') { composingSearch = false; clearBulkSourceSelection(); query = e.target.value; render(); } });
document.addEventListener('input', e => { if (e.target.id === 'search' && !e.isComposing && !composingSearch) { clearBulkSourceSelection(); query = e.target.value; render(); } });
document.addEventListener('change', e => { if (e.target.id === 'category-filter') { clearBulkSourceSelection(); category = e.target.value; render(); } if (e.target.id === 'sort') { sort = e.target.value; render(); } if (e.target.id === 'theme') { document.documentElement.dataset.theme = e.target.value; try { localStorage.setItem('skincare-theme', e.target.value); } catch {} } });
window.addEventListener('hashchange', () => { const previousBrand = brandFilter, route = brandRoute(location.hash); exitBulkSource(); view = route.view; syncBrandFilter(); query = ''; category = ''; if (route.brand || previousBrand) statusFilter = ''; render(); $('#main').focus({ preventScroll: true }); window.scrollTo({ top: 0 }); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !modal.open) reload(); });
try { const theme = localStorage.getItem('skincare-theme'); if (['mint', 'lilac', 'sky'].includes(theme)) { document.documentElement.dataset.theme = theme; $('#theme').value = theme; } } catch {}
document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
await reload();
const logoAbort = new AbortController();
const logoTimeout = setTimeout(() => logoAbort.abort(), 5000);
loadBrandLogos({ signal: logoAbort.signal }).then(logos => { brandLogos = logos; clearTimeout(logoTimeout); if (view === 'overview') render(); });
await openLinkedPreparedBatch();

async function openLinkedPreparedBatch() {
  if (!preparedBatchKey(location.href)) return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  busy = true;
  openModal(`${modalHeader('正在准备这批瓶罐')}<div class="dialog-body"><p role="status">正在读取本地产品资料和图片，稍后一起核对。</p></div>`);
  try {
    const prepared = await loadPreparedBatch(location.href, { signal: controller.signal });
    batchSource = prepared.source;
    applyBatchResult(prepared.result, { photos: prepared.photos, localImages: true });
    history.replaceState(history.state, '', withoutPreparedBatch(location.href));
  } catch (error) {
    const message = controller.signal.aborted ? '读取本地资料超时，请点击原链接重试。' : errorMessage(error);
    openModal(`${modalHeader('这批资料还没有导入')}<div class="dialog-body"><p class="form-error" role="alert">${esc(message)}</p><p>已有产品没有更改。</p></div><div class="dialog-footer"><button class="button primary" data-action="close">关闭</button></div>`);
  } finally { clearTimeout(timeout); busy = false; }
}
