const hasChinese = text => /\p{Script=Han}/u.test(text);
const hasEnglish = text => /\p{Script=Latin}/u.test(text);

/** Split existing bilingual labels without translating or dropping qualifiers. */
export function productNameParts(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  const groups = [], stack = [];
  let start = -1;
  for (let i = 0; i < name.length; i++) {
    const c = name[i];
    if (c === '(' || c === '（') { if (!stack.length) start = i; stack.push(c); }
    else if (c === ')' || c === '）') {
      const open = stack.pop();
      if (!open || (open === '(' ? c !== ')' : c !== '）')) return null;
      if (!stack.length) groups.push({ start, end: i + 1, text: name.slice(start + 1, i).trim() });
    }
  }
  if (stack.length) return null;
  for (const group of groups) {
    const before = name.slice(0, group.start).trim(), after = name.slice(group.end).trim();
    if (before && hasEnglish(before) && !hasChinese(before) && hasChinese(group.text) && !hasChinese(after)) {
      return { chinese: group.text, english: [before, after].filter(Boolean).join(' ') };
    }
    if (before && hasChinese(before) && hasEnglish(group.text) && !hasChinese(group.text) && !after) {
      return { chinese: before, english: group.text };
    }
  }
  return null;
}
export function formatProductName(value) {
  const parts = productNameParts(value);
  return parts ? `${parts.chinese}（${parts.english}）` : typeof value === 'string' ? value.trim() : '';
}
export function chineseProductName(value) {
  return productNameParts(value)?.chinese || (typeof value === 'string' ? value.trim() : '');
}
