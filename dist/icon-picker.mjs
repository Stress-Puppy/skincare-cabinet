import { helpTip } from './help-tooltip.mjs';
import { iconArt } from './illustrations.mjs';
import { categoryIconIds } from './category-icons.mjs';
import { parseIconColor, iconColorChoices } from './icon-colors.mjs';

const forms = [
  ['A1', '按压泵瓶'], ['A2', '高身圆角瓶'], ['A3', '滴管精华瓶'], ['A4', '宽口圆罐'],
  ['A5', '细长软管'], ['A6', '宽身软管'], ['A7', '面膜袋'], ['A8', '圆肩盖瓶'],
  ['B1', '小号水滴袋'], ['B2', '短身旋盖瓶'], ['B3', '细颈安瓶'], ['B4', '扁圆小罐'],
  ['B5', '迷你细软管'], ['B6', '小号太阳袋'], ['B7', '迷你面膜袋'], ['B8', '迷你圆肩瓶'], ['C1', '口红润唇膏'],
];
export const iconChoices = forms.map(([id, name]) => ({ id, name }));
export const isValidIconId = value => typeof value === 'string' && forms.some(([id]) => id === value);
export const parseIconId = value => value == null || value === '' ? '' : isValidIconId(value) ? value : null;
const defaultId = category => categoryIconIds[category] || 'A8';
const labelFor = id => forms.find(item => item[0] === id)?.[1] || '';
const preview = (id, color) => `<span class="icon-choice-art" aria-hidden="true">${iconArt(id, color)}</span>`;

/** The hidden value belongs to this product only; an empty value follows its category. */
export function iconPickerField(product = {}) {
  const value = isValidIconId(product.iconId) ? product.iconId : '';
  const color = parseIconColor(product.iconColor) || '';
  return `<section class="product-icon-picker" aria-labelledby="product-icon-title">
    <div class="product-icon-heading"><div class="field-heading"><strong id="product-icon-title">卡通缩略图</strong>${helpTip('卡通缩略图', '为这瓶挑个小模样。默认跟随品类，也可以只替这一瓶换图案，不影响产品分类。', 'editor-icon-help')}</div></div>
    <input type="hidden" name="iconId" value="${value}">
    <input type="hidden" name="iconColor" value="${color}">
    <button class="product-icon-trigger" id="product-icon-trigger" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="product-icon-options"><span class="icon-trigger-preview"></span><span class="icon-trigger-label"></span><svg class="icon-picker-chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg></button>
    <div class="icon-color-picker" role="group" aria-labelledby="product-icon-color-title">
      <div class="icon-color-heading"><span id="product-icon-color-title">颜色</span><span class="icon-color-current"></span></div>
      <div class="icon-color-controls">
        <button type="button" class="icon-color-swatch icon-color-original" data-icon-color="" aria-label="恢复图案原色" aria-pressed="false" title="原色"><span aria-hidden="true"></span><small>原色</small></button>
        ${iconColorChoices.map(item => `<button type="button" class="icon-color-swatch" data-icon-color="${item.value}" aria-label="${item.name}" aria-pressed="false" title="${item.name}"><span style="--swatch:${item.value}" aria-hidden="true"></span></button>`).join('')}
        <label class="icon-color-custom"><input type="color" id="product-icon-custom-color" value="${color || iconColorChoices[0].value}" aria-label="自选卡通颜色"><span>自选</span></label>
      </div>
    </div>
    <div class="product-icon-options" id="product-icon-options" role="listbox" aria-label="选择卡通缩略图" hidden></div>
  </section>`;
}

/** Mount inside the editor dialog, returning explicit lifecycle hooks. */
export function mountIconPicker(form) {
  const root = form.querySelector('.product-icon-picker');
  if (!root) return { refresh() {}, destroy() {} };
  const trigger = root.querySelector('#product-icon-trigger'), panel = root.querySelector('#product-icon-options');
  const input = form.elements.iconId, category = form.elements.category, colorInput = form.elements.iconColor;
  const colorControls = root.querySelector('.icon-color-controls'), customColor = root.querySelector('#product-icon-custom-color');
  const controller = new AbortController(), listener = { signal: controller.signal };
  let open = false;
  const choices = () => [...panel.querySelectorAll('[data-icon-value]')];
  function close(focus = false) {
    open = false; panel.hidden = true; trigger.setAttribute('aria-expanded', 'false');
    if (focus && trigger.isConnected) trigger.focus({ preventScroll: true });
  }
  function position() {
    if (!open || !trigger.isConnected) return;
    const rect = trigger.getBoundingClientRect(), dialog = form.closest('dialog')?.getBoundingClientRect();
    const leftEdge = Math.max(12, (dialog?.left || 0) + 10), rightEdge = Math.min(innerWidth - 12, (dialog?.right || innerWidth) - 10);
    const width = Math.min(500, rightEdge - leftEdge);
    panel.style.width = `${width}px`; panel.style.left = `${Math.max(leftEdge, Math.min(rect.left, rightEdge - width))}px`;
    const below = innerHeight - rect.bottom - 12, above = rect.top - 12;
    const upward = below < 290 && above > below;
    panel.style.maxHeight = `${Math.min(460, Math.max(120, upward ? above - 6 : below - 6))}px`;
    panel.style.top = `${upward ? Math.max(12, rect.top - panel.offsetHeight - 6) : rect.bottom + 6}px`;
  }
  function refresh() {
    const chosen = isValidIconId(input.value) ? input.value : '', fallback = defaultId(category.value), id = chosen || fallback;
    const color = parseIconColor(colorInput.value) || '';
    trigger.querySelector('.icon-trigger-preview').innerHTML = iconArt(id, color);
    trigger.querySelector('.icon-trigger-label').textContent = chosen ? `${id} · ${labelFor(id)}` : `跟随品类 · ${id} ${labelFor(id)}`;
    trigger.setAttribute('aria-label', `卡通缩略图：${chosen ? id + ' ' + labelFor(id) : '跟随品类 ' + id + ' ' + labelFor(id)}`);
    panel.innerHTML = `<button type="button" class="icon-choice icon-choice-default" role="option" data-icon-value="" aria-selected="${!chosen}" tabindex="-1">${preview(fallback, color)}<span><strong>跟随品类</strong><small>${fallback} · ${labelFor(fallback)}</small></span><span class="icon-choice-check" aria-hidden="true">${!chosen ? '✓' : ''}</span></button>`
      + iconChoices.map(item => `<button type="button" class="icon-choice" role="option" data-icon-value="${item.id}" aria-selected="${chosen === item.id}" tabindex="-1">${preview(item.id, color)}<span><strong>${item.id}</strong><small>${item.name}</small></span><span class="icon-choice-check" aria-hidden="true">${chosen === item.id ? '✓' : ''}</span></button>`).join('');
    colorControls.querySelectorAll('[data-icon-color]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.iconColor === color)));
    const preset = iconColorChoices.find(item => item.value === color);
    root.querySelector('.icon-color-current').textContent = !color ? '保留原色' : preset?.name || `自选 ${color.toUpperCase()}`;
    customColor.closest('label').classList.toggle('is-selected', Boolean(color && !preset));
    // Keep the native color control mounted and focused while its picker emits live input events.
    if (color && customColor.value !== color) customColor.value = color;
    if (open) position();
  }
  function chooseColor(value) {
    const color = parseIconColor(value);
    if (color === null) return;
    colorInput.value = color; colorInput.dispatchEvent(new Event('change', { bubbles: true })); refresh();
  }
  function show(last = false) {
    refresh(); open = true; panel.hidden = false; trigger.setAttribute('aria-expanded', 'true'); position();
    const buttons = choices(), selected = panel.querySelector('[aria-selected="true"]');
    (last ? buttons.at(-1) : selected || buttons[0]).focus({ preventScroll: true });
  }
  function choose(value) {
    if (parseIconId(value) === null) return;
    input.value = value; input.dispatchEvent(new Event('change', { bubbles: true })); refresh(); close(true);
  }
  trigger.addEventListener('click', () => open ? close() : show(), listener);
  colorControls.addEventListener('click', event => {
    const button = event.target.closest('[data-icon-color]');
    if (button) { close(); chooseColor(button.dataset.iconColor); }
  }, listener);
  customColor.addEventListener('input', () => chooseColor(customColor.value), listener);
  customColor.addEventListener('change', () => chooseColor(customColor.value), listener);
  trigger.addEventListener('keydown', event => {
    if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); show(event.key === 'ArrowUp'); }
  }, listener);
  panel.addEventListener('click', event => {
    const option = event.target.closest('[data-icon-value]'); if (option) choose(option.dataset.iconValue);
  }, listener);
  panel.addEventListener('keydown', event => {
    const buttons = choices(), index = buttons.indexOf(document.activeElement);
    const columns = getComputedStyle(panel).gridTemplateColumns.split(' ').length;
    let next;
    if (event.key === 'ArrowRight') next = index + 1;
    else if (event.key === 'ArrowLeft') next = index - 1;
    else if (event.key === 'ArrowDown') next = index === 0 ? 1 : index + columns;
    else if (event.key === 'ArrowUp') next = index <= columns ? 0 : index - columns;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = buttons.length - 1;
    else if (event.key === 'Tab') {
      event.preventDefault(); close();
      const focusable = [...form.querySelectorAll('button,input,select,textarea,a[href]')].filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
      const triggerIndex = focusable.indexOf(trigger);
      (event.shiftKey ? trigger : focusable[triggerIndex + 1] || trigger).focus();
      return;
    }
    if (next !== undefined) { event.preventDefault(); buttons[Math.max(0, Math.min(buttons.length - 1, next))]?.focus(); }
  }, listener);
  document.addEventListener('keydown', event => {
    if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
  }, { ...listener, capture: true });
  document.addEventListener('pointerdown', event => { if (open && !root.contains(event.target)) close(); }, { ...listener, capture: true });
  category.addEventListener('change', refresh, listener);
  window.addEventListener('resize', position, listener);
  document.addEventListener('scroll', event => { if (open && !panel.contains(event.target)) position(); }, { ...listener, capture: true });
  refresh();
  return { refresh, destroy() { close(); controller.abort(); } };
}
