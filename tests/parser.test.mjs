import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDate, parseProductText } from '../dist/parser.mjs';
import { parseCost, parseCurrency, parseGiftSource, formatCost, compareProductPrice } from '../dist/cost.mjs';

test('parses a product with Chinese labels and normalizes dates, PAO and status', () => {
  const { values, recognized, warnings } = parseProductText('产品名称：保湿精华\n品牌：Example\n分类：精华液\n到期日期：2028年2月29日\n开封日期：2026-12-08\n开封后使用期限：12个月\n使用状态：在用\n容量：30 ml');
  assert.deepEqual(values, { name: '保湿精华', brand: 'Example', category: '精华', expiryDate: '2028-02-29', openedDate: '2026-12-08', paoMonths: 12, status: 'opened', volume: '30 ml' });
  assert.equal(recognized.length, 8);
  assert.deepEqual(warnings, []);
});

test('extracts fenced GPT JSON with common English aliases and arrays of supplied advice', () => {
  const { values, warnings } = parseProductText('以下是包装资料：\n```json\n{"product_name":"Sample","expiration_date":"2027-03-02","PAO":"6M","how_to_use":["按包装说明使用","使用后盖紧"],"warnings":["原始注意一","原始注意二"],"source_url":"https://example.com"}\n```\n请核对。');
  assert.equal(values.name, 'Sample');
  assert.equal(values.expiryDate, '2027-03-02');
  assert.equal(values.paoMonths, 6);
  assert.equal(values.usage, '按包装说明使用\n使用后盖紧');
  assert.equal(values.precautions, '原始注意一\n原始注意二');
  assert.equal(values.source, 'https://example.com');
  assert.deepEqual(warnings, []);
});

test('rejects impossible dates and missing months rather than guessing', () => {
  for (const date of ['2027-02-29', '2026-04-31', '2026-13-01', '2026-00-01', '2026-13', '2026年0月', '2026-12-00', '0000-08', '2026', '3年']) {
    const result = parseProductText(`到期日期：${date}`);
    assert.equal(result.values.expiryDate, undefined, date);
    assert.equal(result.warnings.length, 1, date);
  }
});

test('preserves supplied month precision and normalizes year-first date formats', () => {
  for (const [input, expected] of [
    ['2028-08', '2028-08'], ['2028-8', '2028-08'], ['2028年8月', '2028-08'],
    ['2028/8', '2028-08'], ['2028.08', '2028-08'], [' 2028-08 ', '2028-08'],
    ['2028-2-29', '2028-02-29'], ['2028年2月29日', '2028-02-29'],
    ['2028/2/29', '2028-02-29'], ['2028.2.29', '2028-02-29'], ['0099-12', '0099-12'],
  ]) {
    assert.equal(normalizeDate(input), expected, input);
    const parsed = parseProductText(JSON.stringify({ expiryDate: input, openedDate: input }));
    assert.deepEqual(parsed.values, { expiryDate: expected, openedDate: expected }, input);
    assert.deepEqual(parsed.warnings, [], input);
  }
  for (const invalid of [undefined, null, '', 202808, [], {}, '08/2028', '2028/08-15', '2028年8月15', '2028-02-30', '2028-00', '2028-13']) {
    assert.equal(normalizeDate(invalid), null, String(invalid));
  }
});

test('supports multiline notes and does not attach unknown labeled sections', () => {
  const { values } = parseProductText('产品名称：Sample\n注意事项：第一条\n- 第二条\n未知字段：不会进入注意事项\n这一行也不进入\n使用方法：\n1. 第一步\n2. 第二步\n备注：我的记录\n继续记录');
  assert.equal(values.precautions, '第一条\n第二条');
  assert.equal(values.usage, '第一步\n第二步');
  assert.equal(values.notes, '我的记录\n继续记录');
});

test('handles Markdown heading sections, bold labels and two-column tables', () => {
  const { values } = parseProductText('# 我的护肤品\n- **品牌**：Example\n| 字段 | 内容 |\n| --- | --- |\n| 产品名称 | Sample |\n| 开封后保质期 | 6 M |\n### 使用注意事项\n- 原始提醒一\n- 原始提醒二\n### 未知段落\n不要串入提醒\n### 使用方法\n按标签使用');
  assert.deepEqual(values, { brand: 'Example', name: 'Sample', paoMonths: 6, precautions: '原始提醒一\n原始提醒二', usage: '按标签使用' });
});

test('only whitelisted own keys are copied and dangerous keys cannot pollute objects', () => {
  const { values, warnings } = parseProductText('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"prototype":"bad","name":"Safe","unknown":[{"ignore":true}]}');
  assert.deepEqual(values, { name: 'Safe' });
  assert.deepEqual(warnings, []);
  assert.equal({}.polluted, undefined);
  assert.equal(Object.getPrototypeOf(values), Object.prototype);
});

test('rejects multiple product arrays and nested product lists', () => {
  for (const source of ['[{"name":"A"},{"name":"B"}]', '{"products":[{"name":"A"},{"name":"B"}]}']) {
    const result = parseProductText(source);
    assert.deepEqual(result.values, {});
    assert.equal(result.warnings.length, 1);
  }
  assert.equal(parseProductText('[{"name":"One"}]').values.name, 'One');
});

test('accepts only integer PAO values from 1 to 60', () => {
  for (const [input, expected] of [['6M', 6], ['12个月', 12], ['6', 6], ['60 months', 60]]) {
    assert.equal(parseProductText(`PAO: ${input}`).values.paoMonths, expected);
  }
  for (const input of ['0', '61', '-3', '1.5', '半年', '6-12M']) {
    const result = parseProductText(`PAO: ${input}`);
    assert.equal(result.values.paoMonths, undefined);
    assert.equal(result.warnings.length, 1);
  }
});

test('normalizes supported categories and status while preserving supplied text only', () => {
  const result = parseProductText('{"category":"eye cream","status":"finished","precautions":"用户自己提供的注意事项"}');
  assert.deepEqual(result.values, { category: '眼霜', status: 'finished', precautions: '用户自己提供的注意事项' });
  assert.deepEqual(parseProductText('产品名称：只有名字').values, { name: '只有名字' });
  assert.equal(parseProductText('分类：不认识的类别').values.category, undefined);
});

test('invalid JSON, wrong types, empty and unrecognized text fail cleanly', () => {
  assert.equal(parseProductText('{"name":').warnings.length, 1);
  assert.equal(parseProductText('{"name":{"a":1}}').values.name, undefined);
  assert.deepEqual(parseProductText('').values, {});
  assert.deepEqual(parseProductText(null).values, {});
  assert.equal(parseProductText('只是一段没有字段的文字').warnings.length, 1);
  assert.equal(parseProductText('品牌：未知\n到期日期：待确认').recognized.length, 0);
});

test('cost preserves cents and defaults missing legacy values without rounding invalid amounts', () => {
  for (const [value, expected] of [[undefined, 0], [null, 0], ['', 0], ['   ', 0], [0, 0], ['0.00', 0], [25.5, 25.5], ['10.29', 10.29], ['.50', .5], ['001.20', 1.2]]) {
    assert.equal(parseCost(value), expected, String(value));
  }
  for (const value of [-1, '-0.01', '1.005', '12.345', 'AUD 25', '$25', '1,200', '1e2', true, {}, [], Infinity, NaN, '90071992547410']) {
    assert.equal(parseCost(value), null, String(value));
  }
  assert.equal(formatCost({}), 'AUD 0.00');
  assert.equal(formatCost({ cost: 88.8, currency: 'CNY' }), 'CNY 88.80');
});

test('currency supports only AUD and CNY and their explicit aliases', () => {
  for (const value of [undefined, null, '', 'aud', ' AUD ', '澳元', '澳币']) assert.equal(parseCurrency(value), 'AUD');
  for (const value of ['cny', 'CNY', '人民币', 'rmb']) assert.equal(parseCurrency(value), 'CNY');
  for (const value of ['USD', '$', '¥', '元', 'EUR', 0, true, {}]) assert.equal(parseCurrency(value), null);
});

test('price order compares mixed currencies at 1 AUD = 4.5 CNY without altering records', () => {
  const items = [
    { id: 'aud10', cost: 10, currency: 'AUD' },
    { id: 'cny9', cost: 9, currency: 'CNY' },
    { id: 'aud3', cost: 3, currency: 'AUD' },
    { id: 'legacy' },
    { id: 'gift', cost: 0, currency: 'CNY', giftSource: 'friend' },
    { id: 'cny45', cost: 45, currency: 'CNY' },
  ].map(Object.freeze);
  assert.deepEqual([...items].sort(compareProductPrice).map(p => p.id), ['legacy', 'gift', 'cny9', 'aud3', 'aud10', 'cny45']);
  assert.deepEqual([...items].sort((a, b) => compareProductPrice(b, a)).map(p => p.id), ['aud10', 'cny45', 'aud3', 'cny9', 'legacy', 'gift']);
  assert.equal(formatCost(items[0]), 'AUD 10.00');
  assert.equal(formatCost(items[1]), 'CNY 9.00');
});

test('price comparison preserves half-cent differences and exact exchange-rate ties', () => {
  const prices = [{ cost: .05, currency: 'CNY' }, { cost: .01, currency: 'AUD' }, { cost: .04, currency: 'CNY' }];
  assert.deepEqual([...prices].sort(compareProductPrice), [prices[2], prices[1], prices[0]]);
  assert.equal(compareProductPrice({ cost: .02, currency: 'AUD' }, { cost: .09, currency: 'CNY' }), 0);
  assert.equal(compareProductPrice({ cost: '10.00' }, { cost: '45.00', currency: 'rmb' }), 0);
  assert.equal(compareProductPrice({}, { cost: 0, currency: 'CNY', giftSource: 'unknown' }), 0);
});

test('imports explicit cost and currency from JSON and labelled text', () => {
  assert.deepEqual(parseProductText('{"name":"Sample","cost":0,"currency":"aud"}').values, { name: 'Sample', cost: 0, currency: 'AUD' });
  assert.deepEqual(parseProductText('产品名称：面霜\n购买价格：128.50\n币种：人民币').values, { name: '面霜', cost: 128.5, currency: 'CNY' });
  assert.deepEqual(parseProductText('| 成本 | 29.99 |\n| 货币单位 | AUD |').values, { cost: 29.99, currency: 'AUD' });
  assert.deepEqual(parseProductText('{"purchase_price":"10.29","currency_code":"CNY"}').values, { cost: 10.29, currency: 'CNY' });
});

test('missing or unknown cost fields do not overwrite existing editor values', () => {
  for (const text of ['{"name":"Only a name"}', '{"name":"Unknown cost","cost":null,"currency":""}', '产品名称：未提供成本\n成本：未知\n币种：待补充']) {
    const result = parseProductText(text);
    assert.equal(Object.hasOwn(result.values, 'cost'), false);
    assert.equal(Object.hasOwn(result.values, 'currency'), false);
  }
  const invalid = parseProductText('{"cost":-5,"currency":"USD"}');
  assert.deepEqual(invalid.values, {});
  assert.equal(invalid.warnings.length, 2);
});

test('gift source normalizes friend, promotion and forgotten origins', () => {
  for (const value of [undefined, null, '', '  ', '未标注', '未注明']) assert.equal(parseGiftSource(value), '');
  for (const value of ['friend', ' FRIEND ', '朋友赠送', '朋友送的', '朋友送', '🎁']) assert.equal(parseGiftSource(value), 'friend');
  for (const value of ['promotion', '促销赠品', '促销赠送', '促销送的', '促销送', '🛍️']) assert.equal(parseGiftSource(value), 'promotion');
  for (const value of ['unknown', ' UNKNOWN ', 'forgotten', '忘记来源', '忘记了', '忘记', '不记得', '来源不明', '来源未知', '❓', '?']) assert.equal(parseGiftSource(value), 'unknown');
  for (const value of ['gift', '自购', '免费', 0, false, {}, []]) assert.equal(parseGiftSource(value), null);
});

test('gift source is separate from information source and does not imply a cost', () => {
  assert.deepEqual(parseProductText('礼物来源：朋友送的\n资料来源：包装说明').values, { giftSource: 'friend', source: '包装说明' });
  assert.deepEqual(parseProductText('{"gift_source":"promotion","cost":0,"currency":"AUD"}').values, { giftSource: 'promotion', cost: 0, currency: 'AUD' });
  assert.deepEqual(parseProductText('零成本来源：🛍️').values, { giftSource: 'promotion' });
  assert.deepEqual(parseProductText('赠品来源：❓').values, { giftSource: 'unknown' });
  assert.deepEqual(parseProductText('{"giftSource":"forgotten"}').values, { giftSource: 'unknown' });
  assert.deepEqual(parseProductText('来源类型：不记得').values, { giftSource: 'unknown' });
  assert.deepEqual(parseProductText('{"giftSource":"friend","cost":25}').values, { giftSource: 'friend', cost: 25 });
  assert.equal(Object.hasOwn(parseProductText('{"cost":0}').values, 'giftSource'), false);
  assert.equal(Object.hasOwn(parseProductText('{"source":"朋友送的"}').values, 'giftSource'), false);
  assert.equal(formatCost({ cost: 0, currency: 'AUD', giftSource: 'friend' }), 'AUD 0.00');
});

test('explicit unspecified gift origin can clear a selection but missing origins do not overwrite it', () => {
  for (const value of ['', null, '未标注', '未注明']) {
    const parsed = parseProductText(JSON.stringify({ giftSource: value }));
    assert.deepEqual(parsed.values, { giftSource: '' });
    assert.deepEqual(parsed.warnings, []);
  }
  assert.deepEqual(parseProductText('{"name":"未提供赠品来源"}').values, { name: '未提供赠品来源' });
  const invalid = parseProductText('赠品来源：免费');
  assert.deepEqual(invalid.values, {});
  assert.equal(invalid.warnings.length, 1);
});
