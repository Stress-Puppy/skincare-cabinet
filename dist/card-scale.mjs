const STORAGE_KEY = 'skincare-card-scale';
const MIN = 70, MAX = 140;
const clamp = value => Number.isFinite(Number(value)) ? Math.max(MIN, Math.min(MAX, Math.round(Number(value)))) : 100;
let percentage = 100;
try { const saved = localStorage.getItem(STORAGE_KEY); if (saved !== null) percentage = clamp(saved); } catch {}

/** The whole-card size control is available only in the uniform picture-card view. */
export function cardScaleControls(layoutMode) {
  if (layoutMode !== 'masonry') return '';
  return `<div class="card-scale-control" role="group" aria-label="卡片缩放"><label><span>卡片大小</span><input type="range" class="card-scale-slider" min="${MIN}" max="${MAX}" step="5" value="${percentage}" aria-label="卡片大小" aria-valuetext="${percentage}%"></label><output class="card-scale-value">${percentage}%</output><button type="button" class="card-scale-reset" aria-label="恢复卡片大小为100%" title="恢复100%">重置</button></div>`;
}

export function mountCardScale(root) {
  if (!root?.querySelectorAll) return () => {};
  const controls = [...root.querySelectorAll('.card-scale-control')];
  const grids = [...root.querySelectorAll('.product-grid.is-masonry')];
  const cleanups = [];
  function apply(value, persist = true) {
    percentage = clamp(value);
    for (const grid of grids) grid.style.setProperty('--product-card-scale', String(percentage / 100));
    for (const control of controls) {
      const slider = control.querySelector('.card-scale-slider');
      slider.value = String(percentage);
      slider.setAttribute('aria-valuetext', `${percentage}%`);
      control.querySelector('.card-scale-value').textContent = `${percentage}%`;
      control.querySelector('.card-scale-reset').disabled = percentage === 100;
    }
    if (persist) { try { localStorage.setItem(STORAGE_KEY, String(percentage)); } catch {} }
    root.dispatchEvent(new Event('cardscalechange'));
  }
  for (const control of controls) {
    const slider = control.querySelector('.card-scale-slider'), reset = control.querySelector('.card-scale-reset');
    const change = () => apply(slider.value), restore = () => apply(100);
    slider.addEventListener('input', change); reset.addEventListener('click', restore);
    cleanups.push(() => { slider.removeEventListener('input', change); reset.removeEventListener('click', restore); });
  }
  apply(percentage, false);
  return () => { for (const cleanup of cleanups) cleanup(); for (const grid of grids) grid.style.removeProperty('--product-card-scale'); };
}
