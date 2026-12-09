/** Shared choices for product forms, filters, imports, and the GPT prompt. */
export const categories = Object.freeze([
  '卸妆', '洁面', '爽肤水', '精华', '果油', '面霜', '眼霜', '防晒', '面膜',
  '妆前乳', '润唇膏', '痘痘贴', '身体乳', '护手霜', '身体香氛', '除味喷雾',
  '干发喷雾', '发膜', '护发喷雾', '其他',
]);

const normalize = value => value.normalize('NFKC').trim().toLowerCase().replace(/[\s_-]+/g, '');
const aliases = new Map(categories.map(category => [normalize(category), category]));
const categoryAliases = {
  卸妆: ['卸妆油', '卸妆膏', '卸妆乳', '卸妆水', 'makeup remover', 'make-up remover', 'cleansing oil', 'cleansing balm', 'micellar water'],
  洁面: ['洁面乳', '洗面奶', '洁面啫喱', 'cleanser', 'cleansing', 'face wash', 'facial cleanser'],
  爽肤水: ['化妆水', '柔肤水', '爽肤喷雾', '补水爽肤喷雾', '保湿喷雾', 'toner', 'facial toner', 'face mist', 'facial mist'],
  精华: ['精华液', '精华露', 'serum', 'essence', 'facial serum', 'face serum', 'retinol serum'],
  果油: ['玫瑰果油', '玫瑰果籽油', '荷荷巴油', '霍霍巴油', '护肤油', '植物油', 'rosehip oil', 'rose hip oil', 'rosehip seed oil', 'jojoba oil', 'face oil', 'facial oil'],
  面霜: ['乳液', '保湿霜', '日霜', '晚霜', 'cream', 'moisturizer', 'moisturiser', 'face cream', 'facial cream', 'day cream', 'night cream'],
  眼霜: ['eye cream'],
  防晒: ['防晒霜', '防晒乳', '防晒喷雾', 'sunscreen', 'sun cream', 'sunblock'],
  面膜: ['面贴膜', 'mask', 'face mask', 'facial mask', 'sheet mask'],
  妆前乳: ['妆前霜', '妆前底乳', 'primer', 'face primer', 'makeup primer', 'make-up primer'],
  润唇膏: ['唇膏', '护唇膏', 'lip balm', 'lip treatment'],
  痘痘贴: ['痘贴', '痘印护理贴', 'acne patch', 'acne patches', 'pimple patch', 'pimple patches', 'blemish patch', 'blemish patches', 'blemish after-care patch'],
  身体乳: ['身体霜', '身体酸奶', '身体乳液', '身体润肤乳', '身体润肤霜', 'body lotion', 'body cream', 'body butter', 'body yogurt', 'body yoghurt', 'body moisturizer', 'body moisturiser'],
  护手霜: ['手霜', 'hand cream', 'hand lotion', 'hand balm'],
  身体香氛: ['身体香雾', '香氛喷雾', '身体香水', 'body mist', 'body fragrance', 'body spray', 'fragrance mist'],
  除味喷雾: ['身体除味喷雾', '体香喷雾', '止汗喷雾', '除臭喷雾', 'deodorant', 'deodorant spray', 'antiperspirant', 'antiperspirant spray'],
  干发喷雾: ['干洗喷雾', '干洗发喷雾', '干洗发', '免洗洗发喷雾', '免水洗发喷雾', 'dry shampoo', 'dry shampoo spray'],
  发膜: ['免洗发膜', '护发膜', 'hair mask', 'hair masque', 'leave-in hair mask', 'leave-in mask'],
  护发喷雾: ['免洗护发喷雾', '护发素喷雾', 'hair conditioning spray', 'conditioning spray', 'leave-in conditioner spray', 'leave-in conditioning spray', 'detangling spray', 'hair treatment spray'],
  其他: ['other', 'others'],
};
for (const [category, names] of Object.entries(categoryAliases)) {
  for (const name of names) aliases.set(normalize(name), category);
}

/** Normalize only a supplied category; product names and ingredients are not inferred. */
export function parseCategory(value) {
  return typeof value === 'string' ? aliases.get(normalize(value)) ?? null : null;
}
