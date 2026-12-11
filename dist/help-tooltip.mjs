const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function helpTip(label, text, id) {
  return `<span class="inline-help"><button type="button" class="help-trigger" aria-label="${escapeHTML(label)}说明" aria-describedby="${id}">?</button><span class="help-tooltip" id="${id}" role="tooltip">${escapeHTML(text)}</span></span>`;
}

// Delegate from the dialog so newly rendered date previews work too.
export function mountHelpTooltips(root) {
  let active = null, pinned = false, timer;
  const tipFor = target => target?.closest?.('.inline-help');
  function hide() {
    clearTimeout(timer);
    active?.classList.remove('is-open');
    active = null; pinned = false;
  }
  function position() {
    if (!active?.isConnected || !root.open) return hide();
    const tip = active.querySelector('.help-tooltip'), anchor = active.querySelector('button').getBoundingClientRect();
    const dialog = root.getBoundingClientRect();
    const left = Math.max(16, dialog.left + 16), right = Math.min(innerWidth - 16, dialog.right - 16);
    const top = Math.max(12, dialog.top + 12), bottom = Math.min(innerHeight - 12, dialog.bottom - 12);
    tip.style.maxWidth = `${Math.min(300, right - left)}px`;
    const box = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(left, Math.min(anchor.left, right - box.width))}px`;
    tip.style.top = `${anchor.top - box.height - 8 >= top ? anchor.top - box.height - 8 : Math.min(bottom - box.height, anchor.bottom + 8)}px`;
  }
  function show(item) {
    clearTimeout(timer);
    if (item !== active) { hide(); active = item; }
    active.classList.add('is-open'); position();
  }
  root.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const item = tipFor(event.target); if (item) show(item);
  });
  root.addEventListener('pointerout', event => {
    if (!active || pinned || tipFor(event.relatedTarget) === active) return;
    timer = setTimeout(() => { if (!active?.contains(document.activeElement)) hide(); }, 120);
  });
  root.addEventListener('focusin', event => { const item = tipFor(event.target); if (item) show(item); });
  root.addEventListener('focusout', event => { if (tipFor(event.target) === active && !active?.contains(event.relatedTarget)) hide(); });
  root.addEventListener('click', event => {
    if (!event.target.closest('.help-trigger')) return;
    const item = tipFor(event.target);
    if (active === item && pinned) { hide(); event.target.blur(); }
    else { show(item); pinned = true; }
  });
  document.addEventListener('pointerdown', event => { if (active && !active.contains(event.target)) hide(); }, true);
  document.addEventListener('keydown', event => {
    if (active && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); hide(); }
  }, true);
  document.addEventListener('scroll', () => { if (active) position(); }, true);
  window.addEventListener('resize', () => { if (active) position(); });
  root.addEventListener('close', hide);
}
