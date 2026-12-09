import test from 'node:test';
import assert from 'node:assert/strict';
import { productIdentity } from '../dist/product-identity.mjs';

const product = {
  name: 'Alpha Arbutin 2% + HA', brand: 'The Ordinary', volume: '30 mL',
  packSize: 'full', expiryDate: '2028-08', openedDate: '', status: 'unopened',
};

test('identity ignores IDs, amounts and presentation formatting without mutating products', () => {
  const original = structuredClone(product);
  const variant = {
    ...product, id: 'new-record', name: '  Ａｌｐｈａ   Ａｒｂｕｔｉｎ ２％ ＋ ＨＡ  ',
    brand: ' THE   ORDINARY ', volume: '３０ 毫升', expiryDate: '2028年8月',
    quantity: 4, cost: 12, currency: 'CNY', notes: 'Updated description',
  };
  assert.equal(productIdentity(product), productIdentity(variant));
  assert.deepEqual(product, original);
  assert.equal(productIdentity({...product, volume:'3 克 × 20颗（60 克）'}), productIdentity({...product, volume:'3g×20颗(60g)'}));
});

test('different product, brand, strength, volume, format, date or status remains separate', () => {
  for (const patch of [
    {name:'Alpha Arbutin 1% + HA'}, {name:'Alpha Arbutin 2% - HA'},
    {brand:'Other Brand'}, {volume:'15 mL'}, {volume:'30 mL × 2'},
    {packSize:'sample'}, {packSize:''}, {expiryDate:'2028-09'},
    {expiryDate:'2028-08-31'}, {openedDate:'2026-12'}, {status:'opened'},
    {status:'finished'},
  ]) assert.notEqual(productIdentity(product),productIdentity({...product,...patch}),JSON.stringify(patch));
});

test('missing values are exact missing fields, not wildcards or implied known dates', () => {
  const minimal = {name:'产品'};
  assert.equal(productIdentity(minimal), productIdentity({...minimal,brand:'',volume:' ',expiryDate:'',openedDate:null,status:'unopened'}));
  for (const patch of [{brand:'Brand'},{volume:'5 ml'},{expiryDate:'2028-08'},{openedDate:'2026-12-01'}]) {
    assert.notEqual(productIdentity(minimal),productIdentity({...minimal,...patch}));
  }
  assert.notEqual(productIdentity(minimal),productIdentity({...minimal,expiryDate:'bad date'}));
  assert.equal(productIdentity(null),null);
  assert.equal(productIdentity({name:'  '}),null);
  assert.equal(productIdentity({brand:'Brand'}),null);
});

test('package format follows product helper while explicit choices remain authoritative', () => {
  const sample = {name:'保湿小样',volume:'5 mL'};
  assert.equal(productIdentity(sample),productIdentity({...sample,packSize:'sample'}));
  assert.notEqual(productIdentity(sample),productIdentity({...sample,packSize:'full'}));
  assert.equal(productIdentity({name:'面霜',volume:'50 mL'}),productIdentity({name:'面霜',volume:'50 mL',packSize:'full'}));
  assert.equal(productIdentity({name:'面霜',volume:'５０ ｍＬ'}),productIdentity({name:'面霜',volume:'50 mL',packSize:'full'}));
});
