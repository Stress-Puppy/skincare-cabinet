/**
 * Equal-size rows in the existing DOM order. The legacy masonry class is
 * retained for compatibility with existing layout preferences.
 */
export function mountProductLayouts(root) {
  if (!root?.querySelectorAll) return () => {};
  const document = root.ownerDocument || root;
  const view = document.defaultView;
  if (!view) return () => {};

  const grids = [...root.querySelectorAll('.product-grid.is-masonry')];
  if (root.matches?.('.product-grid.is-masonry')) grids.unshift(root);
  // Home previews use a bounded CSS grid shared with the adjacent panels.
  // Keep fixed-width collection positioning out of that grid.
  for (let index = grids.length - 1; index >= 0; index--) {
    if (grids[index].classList.contains('overview-products')) grids.splice(index, 1);
  }
  if (!grids.length) return () => {};

  const EPSILON = 0.2;
  const observedSizes = new Map();
  const imageListeners = [];
  let frame = 0;
  let disposed = false;

  const number = value => Number.parseFloat(value) || 0;
  const pixels = value => `${Math.round(value * 1000) / 1000}px`;
  const write = (element, property, value) => {
    const next = pixels(value);
    if (element.style.getPropertyValue(property) !== next) element.style.setProperty(property, next);
  };
  const rememberStyles = (element, properties) => properties.map(property => ({
    element, property,
    value: element.style.getPropertyValue(property),
    priority: element.style.getPropertyPriority(property),
  }));

  const states = grids.map(grid => {
    const cards = [...grid.children].filter(child => child.matches('.product-card'));
    return {
      grid, cards,
      originalStyles: [
        ...rememberStyles(grid, ['height']),
        ...cards.flatMap(card => rememberStyles(card, ['width', 'left', 'top'])),
      ],
    };
  });

  function layout({ grid, cards }) {
    if (!grid.isConnected) return;
    const style = view.getComputedStyle(grid);
    const bounds = grid.getBoundingClientRect();
    observedSizes.set(grid, { width: bounds.width });
    const paddingLeft = number(style.paddingLeft), paddingRight = number(style.paddingRight);
    const paddingTop = number(style.paddingTop), paddingBottom = number(style.paddingBottom);
    const borderLeft = number(style.borderLeftWidth), borderRight = number(style.borderRightWidth);
    const borderTop = number(style.borderTopWidth), borderBottom = number(style.borderBottomWidth);
    const contentWidth = bounds.width - paddingLeft - paddingRight - borderLeft - borderRight;
    if (contentWidth <= 0) return;

    const columnGap = Number.parseFloat(style.columnGap);
    const scale = 1;
    const gap = (Number.isFinite(columnGap) ? Math.max(0, columnGap) : 14) * scale;
    // Empty columns remain available, so one product never expands across a
    // desktop container. On mobile a single column fills its available width.
    const columns = Math.max(1, Math.floor((contentWidth + gap) / (160 * scale + gap)));
    const availableWidth = (contentWidth - gap * (columns - 1)) / columns;
    const columnWidth = view.innerWidth <= 700 ? availableWidth : Math.min(190 * scale, availableWidth);

    // Write every width before measuring heights to avoid repeated reflow.
    const widthExtras = cards.map(card => {
      const cardStyle = view.getComputedStyle(card);
      return cardStyle.boxSizing === 'border-box' ? 0
        : number(cardStyle.paddingLeft) + number(cardStyle.paddingRight)
          + number(cardStyle.borderLeftWidth) + number(cardStyle.borderRightWidth);
    });
    cards.forEach((card, index) => write(card, 'width', Math.max(0, columnWidth / scale - widthExtras[index])));
    const sizes = cards.map(card => {
      const { width, height } = card.getBoundingClientRect();
      observedSizes.set(card, { width, height });
      return height;
    });
    const rowHeight = Math.max(0, ...sizes);
    cards.forEach((card, index) => {
      const column = index % columns, row = Math.floor(index / columns);
      write(card, 'left', paddingLeft + column * (columnWidth + gap));
      write(card, 'top', paddingTop + row * (rowHeight + gap));
    });
    const rows = Math.ceil(cards.length / columns);
    const contentHeight = rows ? rows * rowHeight + (rows - 1) * gap : 0;
    const height = style.boxSizing === 'border-box'
      ? contentHeight + paddingTop + paddingBottom + borderTop + borderBottom
      : contentHeight;
    write(grid, 'height', height);
  }

  function schedule() {
    if (disposed || frame) return;
    frame = view.requestAnimationFrame(() => {
      frame = 0;
      if (!disposed) states.forEach(layout);
    });
  }

  const observer = view.ResizeObserver ? new view.ResizeObserver(entries => {
    let changed = false;
    for (const { target } of entries) {
      const previous = observedSizes.get(target);
      const { width, height } = target.getBoundingClientRect();
      const isGrid = grids.includes(target);
      const next = isGrid ? { width } : { width, height };
      // Ignore grid-height changes caused by layout itself. Card measurements
      // are cached after writing widths, so our own resizing does not loop.
      if (!previous || Math.abs(width - previous.width) > EPSILON
        || (!isGrid && Math.abs(height - previous.height) > EPSILON)) changed = true;
      observedSizes.set(target, next);
    }
    if (changed) schedule();
  }) : null;

  for (const { grid, cards } of states) {
    observer?.observe(grid);
    for (const card of cards) observer?.observe(card);
    for (const image of grid.querySelectorAll('img')) {
      image.addEventListener('load', schedule);
      image.addEventListener('error', schedule);
      imageListeners.push(image);
    }
  }
  view.addEventListener('resize', schedule);
  document.fonts?.ready.then(schedule).catch(() => {});
  states.forEach(layout);

  return () => {
    if (disposed) return;
    disposed = true;
    if (frame) view.cancelAnimationFrame(frame);
    observer?.disconnect();
    view.removeEventListener('resize', schedule);
    for (const image of imageListeners) {
      image.removeEventListener('load', schedule);
      image.removeEventListener('error', schedule);
    }
    for (const { originalStyles } of states) {
      for (const { element, property, value, priority } of originalStyles) {
        if (value) element.style.setProperty(property, value, priority);
        else element.style.removeProperty(property);
      }
    }
    observedSizes.clear();
  };
}
