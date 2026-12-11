import { helpTip } from './help-tooltip.mjs';

export function quantityField(value) {
  return `<div class="field quantity-field"><span class="field-heading"><label for="quantity-input">数量</label>${helpTip('数量', '下拉选择 1–5，更多数量可直接输入。相同规格、有效期和开封状态可以放在一条记录里；日期或状态不同请分开记录。', 'quantity-help')}</span><div class="quantity-combo"><input id="quantity-input" name="quantity" type="text" inputmode="numeric" pattern="[0-9]{1,4}" maxlength="4" required autocomplete="off" role="combobox" aria-autocomplete="none" aria-expanded="false" aria-controls="quantity-options" aria-describedby="quantity-help" value="${value}"><button type="button" class="quantity-toggle" aria-label="选择数量" aria-expanded="false" aria-controls="quantity-options" tabindex="-1"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div id="quantity-options" class="quantity-options" role="listbox" aria-label="数量" hidden>${[1,2,3,4,5].map(n => `<div id="quantity-option-${n}" role="option" aria-selected="false" data-quantity="${n}">${n}</div>`).join('')}</div></div></div>`;
}

export function mountQuantityControl(root) {
  const combo = root.querySelector('.quantity-combo');
  const input = combo.querySelector('input'), toggle = combo.querySelector('button'), list = combo.querySelector('[role="listbox"]');
  const options = [...list.children];
  let active = -1;
  function highlight(index) {
    active = index;
    options.forEach((option, i) => option.setAttribute('aria-selected', String(i === active)));
    if (active >= 0) input.setAttribute('aria-activedescendant', options[active].id);
    else input.removeAttribute('aria-activedescendant');
  }
  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-expanded', 'false');
    highlight(-1);
  }
  function open() {
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-expanded', 'true');
    highlight(options.findIndex(option => option.dataset.quantity === input.value));
  }
  function choose(option) {
    input.value = option.dataset.quantity;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    close(); input.focus();
  }
  toggle.addEventListener('mousedown', e => e.preventDefault());
  toggle.addEventListener('click', () => { const wasOpen = !list.hidden; input.focus(); wasOpen ? close() : open(); });
  input.addEventListener('click', open);
  input.addEventListener('input', close);
  list.addEventListener('mousedown', e => e.preventDefault());
  list.addEventListener('click', e => { const option = e.target.closest('[role="option"]'); if (option) choose(option); });
  combo.addEventListener('focusout', e => { if (!combo.contains(e.relatedTarget)) close(); });
  combo.addEventListener('keydown', e => {
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      if (list.hidden) { open(); if (active < 0) highlight(e.key === 'ArrowDown' ? 0 : options.length - 1); }
      else highlight((active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
    } else if (e.key === 'Enter' && !list.hidden) {
      e.preventDefault(); if (active >= 0) choose(options[active]); else close();
    } else if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault(); e.stopPropagation(); close();
    } else if (e.key === 'Tab') close();
  });
}
