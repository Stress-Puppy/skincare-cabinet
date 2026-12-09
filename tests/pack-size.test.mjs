import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePackSize, productPackSize } from '../dist/pack-size.mjs';
import { parseProductText } from '../dist/parser.mjs';
test('package format accepts explicit sample/full choices without guessing from capacity', () => {
  for (const v of ['sample','小样','试用装','travel size']) assert.equal(parsePackSize(v),'sample');
  for (const v of ['full','正装','full-size']) assert.equal(parsePackSize(v),'full');
  for (const v of [true,[],{},'50 ml','large']) assert.equal(parsePackSize(v),null);
  assert.equal(productPackSize({volume:'5 ml'}),'');
  assert.equal(productPackSize({volume:'50 mL'}),'full');
  assert.equal(productPackSize({volume:'100毫升'}),'full');
  assert.equal(productPackSize({volume:'50 g'}),'');
  assert.equal(productPackSize({volume:'10 mL × 5'}),'');
  assert.equal(productPackSize({volume:'50 ml',name:'旅行装'}),'sample');
  assert.equal(productPackSize({volume:'80 ml',packSize:'sample'}),'sample');
  assert.equal(productPackSize({name:'保湿小样'}),'sample');
  assert.equal(productPackSize({name:'保湿小样',packSize:'full'}),'full');
  assert.equal(productPackSize({name:'保湿小样',packSize:''}),'');
});
test('import distinguishes missing field, explicit unmarked, and invalid format', () => {
  assert.equal(parseProductText('包装规格：小样').values.packSize,'sample');
  assert.equal(parseProductText('{"packSize":"full"}').values.packSize,'full');
  assert.deepEqual(parseProductText('{"packSize":""}').values,{packSize:''});
  assert.equal(Object.hasOwn(parseProductText('{"name":"产品"}').values,'packSize'),false);
  assert.equal(parseProductText('{"packSize":"大瓶"}').warnings.length,1);
});
