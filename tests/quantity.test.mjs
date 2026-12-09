import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQuantity, totalQuantity } from '../dist/quantity.mjs';
import { parseProductText } from '../dist/parser.mjs';

test('legacy quantities default to one; only positive bounded integers are accepted', () => {
  for (const value of [undefined, null, '', 1, '1']) assert.equal(parseQuantity(value), 1);
  assert.equal(parseQuantity(' 3 '), 3);
  assert.equal(parseQuantity(9999), 9999);
  for (const value of [0, -1, 1.5, 10000, Infinity, NaN, true, [], {}, '2瓶', '1e2', '2.0']) assert.equal(parseQuantity(value), null);
});
test('quantities import explicitly and missing quantities do not overwrite editor values', () => {
  assert.equal(parseProductText('{"quantity":3}').values.quantity, 3);
  assert.equal(parseProductText('数量：2').values.quantity, 2);
  assert.equal(parseProductText('qty: 4').values.quantity, 4);
  assert.equal(parseProductText('{"name":"旧记录"}').values.quantity, undefined);
  assert.equal(parseProductText('数量：未知').values.quantity, undefined);
  assert.equal(parseProductText('{"quantity":0}').warnings.length, 1);
});
test('totals count physical items across grouped and legacy records', () => {
  assert.equal(totalQuantity([{quantity:3},{},{quantity:2}]), 6);
  assert.equal(totalQuantity([]), 0);
});
