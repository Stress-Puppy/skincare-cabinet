import test from 'node:test';
import assert from 'node:assert/strict';
import { categories, parseCategory } from '../dist/categories.mjs';
import { parseProductText } from '../dist/parser.mjs';
import { parseBatchProductText } from '../dist/batch-parser.mjs';
import { gptPrompt } from '../dist/prompt.mjs';

test('all 20 selectable categories round-trip through imports and the shared GPT enum', () => {
  assert.equal(categories.length, 20);
  assert.equal(new Set(categories).size, 20);
  for (const category of categories) {
    const parsed = parseProductText(JSON.stringify({ name: 'Test', category }));
    assert.equal(parsed.values.category, category);
    assert.deepEqual(parsed.warnings, []);
  }
  const enumLine = gptPrompt.split('\n').find(line => line.startsWith('category 仅填写'));
  assert.equal(enumLine, `category 仅填写以下选项之一：${categories.join('、')}。`);
});

test('imports body, hair, and targeted-care aliases into distinct categories', () => {
  const examples = [
    ['bodybutter', '身体乳'], ['Body Yogurt', '身体乳'], ['body_yoghurt', '身体乳'], ['身体霜', '身体乳'],
    ['Dry Shampoo', '干发喷雾'], ['dry-shampoo-spray', '干发喷雾'], ['免洗洗发喷雾', '干发喷雾'],
    ['Rosehip Oil', '果油'], ['rose hip oil', '果油'], ['jojoba oil', '果油'], ['荷荷巴油', '果油'],
    ['Cleansing Oil', '卸妆'], ['cleansing balm', '卸妆'], ['卸妆油', '卸妆'],
    ['leave-in hair mask', '发膜'], ['免洗发膜', '发膜'], ['leave-in conditioner spray', '护发喷雾'],
    ['hand cream', '护手霜'], ['lip balm', '润唇膏'], ['pimple patches', '痘痘贴'], ['痘印护理贴', '痘痘贴'],
    ['face primer', '妆前乳'], ['body mist', '身体香氛'], ['deodorant spray', '除味喷雾'],
  ];
  const result = parseBatchProductText(JSON.stringify(examples.map(([category], index) => ({ name: `Product ${index}`, category }))));
  assert.equal(result.items.length, examples.length);
  assert.deepEqual(result.warnings, []);
  result.items.forEach((item, index) => {
    assert.equal(item.values.category, examples[index][1], examples[index][0]);
    assert.deepEqual(item.warnings, []);
  });
});

test('preserves familiar skincare aliases and keeps serum distinct from cleansing and facial oils', () => {
  for (const [input, expected] of [
    ['cleanser', '洁面'], ['cleansing', '洁面'], ['精华液', '精华'], ['serum', '精华'],
    ['eye cream', '眼霜'], ['乳液', '面霜'], ['moisturiser', '面霜'], ['sun cream', '防晒'], ['mask', '面膜'],
  ]) assert.equal(parseCategory(input), expected);

  for (const category of ['精华', 'serum', 'retinol serum']) {
    const parsed = parseProductText(JSON.stringify({ name: 'The Ordinary Retinol 0.5% in Squalane', category, notes: '角鲨烷为基底，含油精华' }));
    assert.equal(parsed.values.category, '精华');
    assert.deepEqual(parsed.warnings, []);
  }
});

test('category normalization does not infer a category from product names or ambiguous ingredient text', () => {
  assert.equal(parseProductText('产品名称：The Ordinary Retinol in Squalane').values.category, undefined);
  assert.equal(parseProductText('产品名称：Sukin Rosehip Oil\n品类：其他').values.category, '其他');
  for (const value of ['oil', 'squalane', 'retinol in squalane', '护发产品', '', null, 3, {}]) assert.equal(parseCategory(value), null);
  const result = parseProductText('产品名称：Test\n品类：retinol in squalane');
  assert.equal(result.values.category, undefined);
  assert.equal(result.warnings.length, 1);
});
