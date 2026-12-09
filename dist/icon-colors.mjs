/** Empty means the artwork's original colours; explicit colours belong to one product. */
export const iconColorChoices = [
  { name: '薄荷绿', value: '#b6d9ca' },
  { name: '樱花粉', value: '#f2c2cf' },
  { name: '奶油黄', value: '#f4dfa0' },
  { name: '蜜桃橙', value: '#f4c7a6' },
  { name: '雾霾蓝', value: '#b9d4eb' },
  { name: '薰衣草紫', value: '#d8c4e8' },
];

export function parseIconColor(value) {
  if (value == null || value === '') return '';
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : null;
}

function blend(base, target, amount) {
  const channels = [1, 3, 5].map(index => Math.round(
    parseInt(base.slice(index, index + 2), 16) * (1 - amount)
    + parseInt(target.slice(index, index + 2), 16) * amount,
  ).toString(16).padStart(2, '0'));
  return `#${channels.join('')}`;
}

// Recolour known paint attributes only. Geometry, transparent areas and cream labels stay intact.
export function colorizeIcon(shape, value) {
  const color = parseIconColor(value);
  if (!color) return shape;
  const luminance = [1, 3, 5].reduce((sum, index, i) => sum + parseInt(color.slice(index, index + 2), 16) / 255 * [.2126, .7152, .0722][i], 0);
  const edge = luminance < .3 ? '#fffaf1' : '#344552';
  const roles = {
    body: color,
    line: blend(color, edge, .48),
    cap: blend(color, edge, .38),
    detail: blend(color, '#344552', .72),
    seam: blend(color, edge, .25),
    highlight: blend(color, '#fffaf1', .55),
  };
  const paints = new Map();
  for (const [role, originals] of Object.entries({
    body: ['#b6d9ca', '#e9d6e9', '#f9dfbf', '#f3d6c5', '#d7e8dc', '#dcebdd'],
    line: ['#739b87', '#ac8caf', '#c69d74'],
    cap: ['#355a49', '#d88362', '#b7a1bd'],
    detail: ['#9978a0', '#87648a', '#cc4a32'],
    seam: ['#d1bfd5', '#cdb4cf', '#9fbaa5', '#668778'],
    highlight: ['#d7eee1'],
  })) for (const original of originals) paints.set(original, roles[role]);
  return shape.replace(/\b(fill|stroke)="(#[\da-f]{6})"/gi, (attribute, kind, original) =>
    paints.has(original.toLowerCase()) ? `${kind}="${paints.get(original.toLowerCase())}"` : attribute);
}
