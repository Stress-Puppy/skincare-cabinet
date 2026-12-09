import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBatchProductText, MAX_BATCH_BYTES } from '../dist/batch-parser.mjs';

const names = result => result.items.map(item => item.values.name);
test('reads arrays and supported wrappers while preserving quantity, format and image metadata', () => {
  const data = [{name:'A',quantity:3,packSize:'sample',imageUrl:'https://example.com/a.png',imageSource:'https://example.com/a'}, {name:'B',volume:'50 ml',packSize:'full',quantity:1}];
  for (const input of [data, {products:data}, {items:data}, {'产品列表':data}, {'护肤品列表':data}]) {
    const result = parseBatchProductText(JSON.stringify(input));
    assert.deepEqual(names(result),['A','B']); assert.deepEqual(result.warnings,[]);
    assert.equal(result.items[0].values.quantity,3);assert.equal(result.items[0].values.packSize,'sample');
    assert.equal(result.items[0].values.imageUrl,data[0].imageUrl);assert.equal(result.items[1].values.packSize,'full');
  }
});
test('multiple JSON code blocks are all parsed and malformed later blocks reject the entire batch', () => {
  const good='产品资料如下：\n```json\n{"name":"A"}\n```\n第二件：\n```json\n[{"name":"B"},{"name":"C"}]\n```\n请核对。';
  assert.deepEqual(names(parseBatchProductText(good)),['A','B','C']);
  for(const bad of [good.replace('[{"name":"B"},{"name":"C"}]','{"name":"B",}'),good+'\n```json\n{"name":"D"}', '[{"name":"A"},null]', '[{"name":"A"},[]]', '[{"name":"A"},"B"]']) {
    const result=parseBatchProductText(bad);assert.deepEqual(result.items,[]);assert.equal(result.warnings.length,1);
  }
});
test('labelled text splits on separators and repeated names without mixing multiline notes', () => {
  const result = parseBatchProductText('产品名称：A\n品牌：甲\n备注：第一瓶\n只属于 A\n---\n产品名称：B\n品牌：乙\n注意事项：包装文字\n产品名称：C\n数量：5');
  assert.deepEqual(names(result),['A','B','C']);
  assert.equal(result.items[0].values.notes,'第一瓶\n只属于 A');assert.equal(result.items[0].values.brand,'甲');
  assert.equal(result.items[1].values.precautions,'包装文字');assert.equal(result.items[1].values.brand,'乙');
  assert.deepEqual(result.items[2].values,{name:'C',quantity:5});
  assert.deepEqual(names(parseBatchProductText('1. **产品名称**：D\n包装规格：小样\n2. **产品名称**：E\n包装规格：正装')),['D','E']);
  assert.deepEqual(names(parseBatchProductText('| 产品名称 | F |\n| 品牌 | 甲 |\n| 产品名称 | G |\n| 品牌 | 乙 |')),['F','G']);
});
test('individual field warnings are retained for review and missing names are visible', () => {
  const result = parseBatchProductText('[{"name":"A","expiryDate":"2027-02-29","quantity":0},{"brand":"B","packSize":"large"}]');
  assert.equal(result.items.length,2);assert.equal(result.warnings.length,0);
  assert.equal(result.items[0].warnings.length,2);assert.equal(result.items[0].values.quantity,undefined);
  assert.equal(result.items[1].warnings.length,2);assert.ok(result.items[1].warnings.some(w=>w.includes('产品名称')));
});
test('whitelisting excludes IDs, unsafe keys and arbitrary nested values', () => {
  const result = parseBatchProductText('[{"name":"A","id":"existing","__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"unknown":"x"}]');
  assert.deepEqual(result.items[0].values,{name:'A'});assert.equal({}.polluted,undefined);
});
test('backup, empty lists, nested lists, ambiguous wrappers and oversized inputs fail atomically', () => {
  for(const input of ['{"format":"skincare-backup","products":[{"name":"A"}]}','[]','{"products":null}','[{"name":"A"},{"products":[{"name":"B"}]}]','{"products":[{"name":"A"}],"items":[{"name":"B"}]}',JSON.stringify(Array.from({length:101},(_,i)=>({name:String(i)}))),'a'.repeat(MAX_BATCH_BYTES+1),'汉'.repeat(Math.floor(MAX_BATCH_BYTES/3)+1)]) {
    const result=parseBatchProductText(input);assert.equal(result.items.length,0);assert.equal(result.warnings.length,1);
  }
  assert.equal(parseBatchProductText(JSON.stringify(Array.from({length:100},(_,i)=>({name:String(i)})))).items.length,100);
});

test('adjacent JSON objects import as separate products with or without whitespace', () => {
  const products = [{name:'A',quantity:2,volume:'30 mL'}, {name:'B',quantity:3,packSize:'sample'}, {name:'C',currency:'CNY',cost:4}];
  for (const separator of ['', '\n', '\n\n', ' \t\r\n ']) {
    const result = parseBatchProductText(products.map(p => JSON.stringify(p)).join(separator));
    assert.deepEqual(names(result), ['A','B','C']);
    assert.deepEqual(result.warnings, []);
    assert.equal(result.items[0].values.quantity,2);
    assert.equal(result.items[1].values.quantity,3);
    assert.equal(result.items[2].values.cost,4);
  }
  const wrapped = parseBatchProductText('{"products":[{"name":"A"},{"name":"B"}]}');
  assert.deepEqual(names(wrapped),['A','B']);
  assert.deepEqual(wrapped.warnings,[]);
});

test('adjacent-object boundaries do not split braces, quotes, or backslashes inside strings', () => {
  const first = {name:'A',notes:'literal }{ and [{"name":"not a product"}] with "quoted" text, slash \\ and escaped quote \\" end'};
  const second = {name:'B',notes:'closing } and opening { plus newline\nremain in this product'};
  const input = JSON.stringify(first) + JSON.stringify(second);
  for (const source of [input, '```json\n'+input+'\n```']) {
    const result=parseBatchProductText(source);
    assert.deepEqual(names(result),['A','B']);
    assert.deepEqual(result.warnings,[]);
    assert.equal(result.items[0].values.notes,first.notes);
    assert.equal(result.items[1].values.notes,second.notes);
  }
});

test('malformed later object or trailing non-JSON data rejects all adjacent records', () => {
  for (const tail of ['{"name":"B"', '{"name":"B",}', '{"name":"B","notes":"unfinished}', '请核对。', 'null', '{"name":"B"} extra', ',{"name":"B"}']) {
    const result=parseBatchProductText('{"name":"A"}'+tail);
    assert.deepEqual(result.items,[],tail);
    assert.equal(result.warnings.length,1,tail);
  }
  const overLimit=Array.from({length:101},(_,i)=>JSON.stringify({name:String(i)})).join('');
  assert.deepEqual(parseBatchProductText(overLimit).items,[]);
  assert.equal(parseBatchProductText(overLimit).warnings.length,1);
});

test('batch records retain individual month/day precision without date warnings', () => {
  const result = parseBatchProductText('[{"name":"月份记录","expiryDate":"2028-08","openedDate":"2026年11月"},{"name":"日期记录","expiryDate":"2028-08-15","openedDate":"2026-11-09"}]');
  assert.deepEqual(result.warnings, []);
  assert.equal(result.items[0].values.expiryDate, '2028-08');
  assert.equal(result.items[0].values.openedDate, '2026-11');
  assert.equal(result.items[1].values.expiryDate, '2028-08-15');
  assert.equal(result.items[1].values.openedDate, '2026-11-09');
  assert.ok(result.items.every(item => item.warnings.length === 0));
});
