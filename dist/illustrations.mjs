/** Native vector artwork. Product canvases are transparent: no backdrop or floor. */
import { categoryIconIds } from './category-icons.mjs';
import { colorizeIcon, parseIconColor } from './icon-colors.mjs';
const P = {
  cream: '#fffaf1', ink: '#355a49', mint: '#b6d9ca', mintLine: '#739b87',
  peach: '#f9dfbf', peachLine: '#c69d74', coral: '#d88362',
  lilac: '#e9d6e9', lilacLine: '#ac8caf', purple: '#b7a1bd',
};
const label = (x, y, width, height, radius = 3) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${P.cream}"/>`;
const drop = (x, y, color, scale = 1) => `<path d="M0-8C-2-4-6 0-6 4a6 6 0 0 0 12 0C6 0 2-4 0-8Z" transform="translate(${x} ${y}) scale(${scale})" fill="${color}"/>`;
const sun = (x, y, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})" stroke="#cc4a32" stroke-width="1.5"><circle r="4.5" fill="none"/><path d="M0-10v2M0 8v2M-10 0h2M8 0h2M-7-7l1.5 1.5M5.5 5.5 7 7M7-7 5.5-5.5M-5.5 5.5-7 7"/></g>`;
const smallStar = (x, y, color, scale = 1) => `<path d="m0-8 2.3 5.7L8 0 2.3 2.3 0 8-2.3 2.3-8 0-2.3-2.3Z" transform="translate(${x} ${y}) scale(${scale})" fill="${color}"/>`;
const eye = (x, y, color, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${color}"><path d="M-9 0Q0-10 9 0Q0 10-9 0Z"/><circle r="2.5" fill="${color}" stroke="none"/></g>`;
const brand = (x, y, color, size = 16) => `<text x="${x}" y="${y}" text-anchor="middle" fill="${color}" font-family="Georgia,serif" font-size="${size}" font-weight="bold">B.</text>`;

// Each silhouette is drawn separately: pump, tall bottle, dropper, jar, tube,
// squeeze bottle, foil pouch and a rounded all-purpose bottle.
const FULL = {
  洁面: `<g transform="rotate(-3 45 61)">
    <rect x="24" y="35" width="43" height="67" rx="12" fill="${P.mint}" stroke="${P.mintLine}"/>
    <rect x="34" y="27" width="23" height="11" rx="3" fill="${P.ink}"/>
    <path d="M40 27V19Q40 15 44 15H68V21H49V27Z" fill="${P.ink}"/>
    ${label(31, 55, 29, 29)}${drop(45.5, 68, P.mintLine, .75)}
    <path d="M38 91h15" stroke="${P.mintLine}"/>
  </g>`,
  爽肤水: `<g transform="rotate(-3 45 58)">
    <rect x="27" y="27" width="37" height="76" rx="10" fill="${P.mint}" stroke="${P.mintLine}"/>
    <rect x="29" y="10" width="33" height="20" rx="4" fill="${P.ink}"/>
    <path d="M32 34v55" stroke="#d7eee1" stroke-width="2"/>
    ${label(33, 48, 25, 33)}${brand(45.5, 68, P.ink, 16)}
    <path d="M38 74h15M39 89h13" stroke="${P.mintLine}"/>
  </g>`,
  精华: `<g transform="rotate(4 45 64)">
    <rect x="24" y="50" width="43" height="53" rx="10" fill="${P.lilac}" stroke="${P.lilacLine}"/>
    <rect x="30" y="39" width="31" height="14" rx="3" fill="${P.cream}" stroke="${P.lilacLine}"/>
    <rect x="36" y="15" width="19" height="26" rx="8" fill="${P.purple}"/>
    <path d="M36 45h19" stroke="#d1bfd5"/>
    ${label(31, 66, 29, 23)}${drop(45.5, 76, '#9978a0', .65)}
    <path d="M39 96h13" stroke="${P.lilacLine}"/>
  </g>`,
  面霜: `<g transform="rotate(-3 45 78)">
    <rect x="17" y="56" width="58" height="45" rx="11" fill="${P.lilac}" stroke="${P.lilacLine}"/>
    <rect x="16" y="43" width="60" height="17" rx="5" fill="${P.cream}" stroke="${P.lilacLine}"/>
    <path d="M21 50h50M22 64h48" stroke="#cdb4cf"/>
    ${label(28, 70, 36, 21)}${brand(46, 86, '#87648a', 16)}
  </g>`,
  眼霜: `<g transform="rotate(4 45 58)">
    <path d="M31 15H60L56 91H35Z" fill="#d7e8dc" stroke="${P.mintLine}"/>
    <path d="M33 21h25" stroke="${P.mintLine}"/>
    <rect x="35" y="89" width="21" height="14" rx="3" fill="${P.mintLine}"/>
    ${label(34, 42, 23, 29, 2)}${eye(45.5, 55, P.ink, .75)}
    <path d="M40 78h11" stroke="${P.mintLine}"/>
  </g>`,
  防晒: `<g transform="rotate(-2 45 60)">
    <path d="M22 18H69L62 92H29Z" fill="${P.peach}" stroke="${P.peachLine}"/>
    <path d="M25 25h41" stroke="${P.peachLine}"/>
    <rect x="29" y="90" width="33" height="13" rx="3" fill="${P.coral}"/>
    <circle cx="45.5" cy="53" r="14" fill="${P.cream}"/>
    ${sun(45.5, 53, .8)}<path d="M36 76h20M39 82h14" stroke="${P.peachLine}"/>
  </g>`,
  面膜: `<g transform="rotate(3 45 63)">
    <path d="M25 20H65Q69 20 69 24V31L66 33L69 35V98Q69 103 65 103H25Q21 103 21 99V35L24 33L21 31V24Q21 20 25 20Z" fill="#dcebdd" stroke="${P.mintLine}"/>
    <path d="M28 27h34M28 96h34" stroke="#9fbaa5"/>
    ${label(29, 42, 32, 43, 12)}
    <path d="M36 52Q45 47 54 52C57 64 53 76 45 79C37 76 33 64 36 52Z" fill="none" stroke="${P.mintLine}"/>
    <path d="M38 60h4M48 60h4M42 71q3 2 6 0" fill="none" stroke="${P.mintLine}"/>
  </g>`,
  其他: `<g transform="rotate(3 45 65)">
    <path d="M35 31H56Q67 33 67 46V91Q67 103 56 103H35Q24 103 24 91V46Q24 33 35 31Z" fill="#f3d6c5" stroke="${P.peachLine}"/>
    <rect x="34" y="16" width="23" height="18" rx="4" fill="${P.coral}"/>
    ${label(31, 54, 29, 31)}${smallStar(45.5, 68, '#cc4a32', .85)}
    <path d="M38 77h15M37 94h17" stroke="${P.peachLine}"/>
  </g>`,
};

// Sample packs have their own travel-size silhouettes, seals and closures.
const SAMPLE = {
  洁面: `<g transform="rotate(-5 45 76)">
    <path d="M30 50H61L59 54L62 58V96L59 99H29L31 95L28 91V57Z" fill="#d7e8dc" stroke="${P.mintLine}"/>
    <path d="M34 56h21M33 93h22" stroke="#9fbaa5"/>
    ${label(34, 65, 22, 21, 2)}${drop(45, 75, P.mintLine, .55)}
  </g>`,
  爽肤水: `<g transform="rotate(4 45 76)">
    <rect x="31" y="49" width="29" height="52" rx="9" fill="${P.mint}" stroke="${P.mintLine}"/>
    <rect x="32" y="37" width="27" height="15" rx="3" fill="${P.ink}"/>
    <path d="M37 42v5M42 42v5M47 42v5M52 42v5" stroke="#668778"/>
    ${label(36, 67, 19, 22, 2)}${brand(45.5, 83, P.ink, 12)}
  </g>`,
  精华: `<g transform="rotate(-4 45 76)">
    <path d="M40 56V43H50V56L55 64V94Q55 102 45 102Q35 102 35 94V64Z" fill="${P.lilac}" stroke="${P.lilacLine}"/>
    <path d="M40 43L37 35H53L50 43Z" fill="${P.purple}" stroke="${P.lilacLine}"/>
    <path d="M40 52h10" stroke="${P.lilacLine}"/>
    ${label(39, 71, 12, 17, 2)}${drop(45, 78, '#9978a0', .4)}
  </g>`,
  面霜: `<g transform="rotate(4 45 85)">
    <rect x="23" y="75" width="44" height="26" rx="8" fill="${P.lilac}" stroke="${P.lilacLine}"/>
    <rect x="22" y="65" width="46" height="12" rx="4" fill="${P.cream}" stroke="${P.lilacLine}"/>
    <path d="M28 70h34" stroke="#cdb4cf"/>
    ${label(32, 82, 26, 13, 2)}${brand(45, 92, '#87648a', 10)}
  </g>`,
  眼霜: `<g transform="rotate(-5 45 75)">
    <path d="M34 44H57L54 91H37Z" fill="#d7e8dc" stroke="${P.mintLine}"/>
    <path d="M36 49h19" stroke="${P.mintLine}"/>
    <rect x="37" y="90" width="17" height="12" rx="3" fill="${P.mintLine}"/>
    ${label(37, 61, 17, 18, 2)}${eye(45.5, 70, P.ink, .55)}
  </g>`,
  防晒: `<g transform="rotate(5 45 75)">
    <path d="M27 45H62L60 49L63 53V97L60 101H28L30 97L27 94V53L29 49Z" fill="${P.peach}" stroke="${P.peachLine}"/>
    <path d="M33 53h24M33 94h24" stroke="${P.peachLine}"/>
    <circle cx="45" cy="74" r="12" fill="${P.cream}"/>${sun(45, 74, .65)}
  </g>`,
  面膜: `<g transform="rotate(-4 45 80)">
    <path d="M26 56H64V64L61 66L64 68V101H26V68L29 66L26 64Z" fill="#dcebdd" stroke="${P.mintLine}"/>
    <path d="M32 62h26M32 95h26" stroke="#9fbaa5"/>
    ${label(34, 70, 22, 20, 8)}
    <path d="M39 76h3M48 76h3M42 83q3 2 6 0" fill="none" stroke="${P.mintLine}"/>
  </g>`,
  其他: `<g transform="rotate(4 45 79)">
    <rect x="31" y="55" width="29" height="46" rx="8" fill="#f3d6c5" stroke="${P.peachLine}"/>
    <rect x="35" y="43" width="21" height="15" rx="3" fill="${P.coral}"/>
    ${label(36, 69, 19, 19, 2)}${smallStar(45.5, 78, '#cc4a32', .65)}
  </g>`,
};

// A balm stick with its cap beside it; no background or floor.
const LIPSTICK = `<g transform="rotate(-5 35 65)">
  <path d="M26 57V32Q26 28 30 25L42 17Q47 14 47 21V57Z" fill="#e793a3" stroke="${P.lilacLine}"/>
  <path d="m30 31 10-7" stroke="${P.cream}" stroke-width="2" opacity=".7"/>
  <rect x="23" y="51" width="28" height="14" rx="3" fill="${P.peach}" stroke="${P.peachLine}"/>
  <path d="M27 57h20" stroke="${P.peachLine}"/>
  <rect x="21" y="63" width="32" height="40" rx="6" fill="${P.lilac}" stroke="${P.lilacLine}"/>
  ${label(27, 73, 20, 18, 3)}
  <path d="M37 79c3-5 8-1 5 2l-5 5-5-5c-3-3 2-7 5-2Z" fill="#e793a3"/>
  <path d="M27 97h20" stroke="${P.lilacLine}"/>
</g><g transform="rotate(8 67 84)">
  <rect x="57" y="65" width="22" height="38" rx="6" fill="${P.lilac}" stroke="${P.lilacLine}"/>
  <path d="M61 97h14M61 71v15" stroke="${P.cream}" stroke-width="1.6"/>
  ${smallStar(68, 83, P.lilacLine, .45)}
</g>`;

const ART_CATEGORIES = ['洁面', '爽肤水', '精华', '面霜', '眼霜', '防晒', '面膜', '其他'];

/** Stable catalogue identifiers, independent of the category assignments. */
export function iconArt(id, color = '') {
  const code = typeof id === 'string' && (/^[AB][1-8]$/.test(id) || id === 'C1') ? id : 'A8';
  const key = ART_CATEGORIES[Number(code[1]) - 1];
  const shape = code === 'C1' ? LIPSTICK : code[0] === 'B' ? SAMPLE[key] : FULL[key];
  const chosenColor = parseIconColor(color) || '';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="product-art" data-art-id="${code}"${chosenColor ? ` data-art-color="${chosenColor}"` : ''} viewBox="0 0 90 112" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${colorizeIcon(shape, chosenColor)}</svg>`;
}

/** The chosen silhouette is shared by sample/full products; CSS sets their size. */
export function productArt(category, color = '') {
  return iconArt(Object.hasOwn(categoryIconIds, category) ? categoryIconIds[category] : 'A8', color);
}

const place = (shape, x, y, scale, rotation = 0) => `<g transform="translate(${x} ${y}) scale(${scale})"><g transform="rotate(${rotation} 45 95)">${shape}</g></g>`;
const stand = (shape, center, baseline, scale = 1, rotation = 0) => place(shape, center - 45 * scale, baseline - 103 * scale, scale, rotation);
// A wide arrangement with pronounced rising and falling positions. Mix small packs between larger
// bottles, with hand-set spacing and lean, while keeping every label visible.
const HERO_PACKAGES = [
  [FULL.爽肤水, 34, 125, 1.10, -6],
  [SAMPLE.精华, 80, 166, 1.03, 10],
  [FULL.洁面, 129, 151, 1.12, 2],
  [SAMPLE.面霜, 187, 120, .96, -9],
  [FULL.防晒, 246, 113, 1.15, -6],
  [SAMPLE.眼霜, 295, 175, .98, 8],
  [FULL.精华, 345, 149, 1.14, 4],
  [SAMPLE.面膜, 397, 118, .88, -8],
  [FULL.面霜, 463, 163, 1.08, 3],
  [SAMPLE.爽肤水, 522, 130, .95, 10],
  [FULL.面膜, 578, 137, 1.08, -6],
  [SAMPLE.防晒, 635, 180, .91, 7],
  [FULL.眼霜, 684, 115, 1.03, -9],
  [SAMPLE.洁面, 732, 166, .88, 10],
  [FULL.其他, 779, 149, 1.10, 3],
  [SAMPLE.其他, 827, 108, .88, -7],
];
const HERO_COLLECTION = HERO_PACKAGES.map(([shape, x, y, scale, lean]) =>
  `<g class="hero-package">${stand(shape, x, y, scale, lean)}</g>`).join('');

const SAMPLE_SHAPES = new Set(Object.values(SAMPLE));
const HERO_SHADOWS = HERO_PACKAGES.map(([shape, x, y, scale]) =>
  `<ellipse cx="${x}" cy="${y + 7}" rx="${(SAMPLE_SHAPES.has(shape) ? 13 : 22) * scale}" ry="${2.5 * scale}"/>`).join('');

/** All packages spread horizontally with varied height, scale and gentle lean. */
export function heroArt(large = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 868 205" class="bottle-art${large ? ' large' : ''}" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><g class="hero-soft-shadows" fill="#355a49" opacity=".06" style="filter:blur(1.8px)">${HERO_SHADOWS}</g><path d="M73 35h24M85 23v24" stroke="#cc4a32" stroke-width="1.4" opacity=".4"/>${smallStar(195, 45, '#d9b558', .7)}<path d="M420 37h11M425.5 31.5v11" stroke="#cc4a32" stroke-width="1.3" opacity=".4"/>${smallStar(755, 34, '#d9b558', .55)}${HERO_COLLECTION}<path d="M850 148c8-12 17-5 9 4l-9 8-9-8c-8-9 1-16 9-4Z" fill="#cc4a32" opacity=".75"/></svg>`;
}
