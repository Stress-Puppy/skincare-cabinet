import test from 'node:test';
import assert from 'node:assert/strict';
import { planProductEntries, collisionQuantities, resolveProductEntries } from '../dist/product-dedup.mjs';

const record = (id, extra = {}) => ({id, name:'面霜',brand:'Brand',volume:'50 mL',packSize:'full',status:'unopened',expiryDate:'2028-08',openedDate:'',quantity:2,createdAt:'2026-01-01',...extra});

test('existing collisions require an explicit add/keep choice and preserve identifiers', () => {
  const old=record('existing'), incoming=record('incoming',{quantity:3,createdAt:'2030-01-01'});
  const plan=planProductEntries([incoming],[old]);
  assert.equal(plan.collisions.length,1);assert.equal(plan.groups[0].base,old);
  assert.deepEqual(collisionQuantities(plan,0),{existingQuantity:2,incomingQuantity:3});
  assert.throws(()=>resolveProductEntries(plan),/请确认/);
  const kept=resolveProductEntries(plan,{0:'keep'}).products[0];
  assert.equal(kept.id,'existing');assert.equal(kept.createdAt,'2026-01-01');assert.equal(kept.quantity,2);
  assert.equal(resolveProductEntries(plan,{0:'add'}).products[0].quantity,5);
  assert.equal(old.quantity,2);assert.equal(incoming.quantity,3);
});

test('within-batch duplicates keep a single group and each decision uses the current total', () => {
  const plan=planProductEntries([record('a'),record('b',{quantity:3}),record('c',{quantity:4})],[]);
  assert.deepEqual(plan.entries.map(x=>x.match),['new','batch','batch']);
  assert.deepEqual(collisionQuantities(plan,1,{}),{existingQuantity:2,incomingQuantity:3});
  assert.throws(()=>collisionQuantities(plan,2,{}),/请确认/);
  assert.deepEqual(collisionQuantities(plan,2,{1:'add'}),{existingQuantity:5,incomingQuantity:4});
  const result=resolveProductEntries(plan,{1:'add',2:'keep'});
  assert.equal(result.products.length,1);assert.equal(result.products[0].id,'a');assert.equal(result.products[0].quantity,5);assert.equal(result.newCount,1);
});

test('known data and image provenance survive while missing text and PAO may be filled', () => {
  const photo=new Blob(['old']),originalPhoto=new Blob(['old original']),replacement=new Blob(['new']);
  const old=record('old',{cost:19,currency:'AUD',notes:'My notes',source:'Original source',paoMonths:null,usage:'',photo,originalPhoto,imageUrl:'https://old/image',imageSource:'https://old/page'});
  const incoming=record('new',{cost:0,currency:'CNY',notes:'Imported notes',source:'New source',paoMonths:12,usage:'Supplied usage',photo:replacement,imageUrl:'https://new/image',imageSource:'https://new/page'});
  const merged=resolveProductEntries(planProductEntries([incoming],[old]),{0:'keep'}).products[0];
  assert.equal(merged.cost,19);assert.equal(merged.currency,'AUD');assert.equal(merged.notes,'My notes');assert.equal(merged.source,'Original source');
  assert.equal(merged.paoMonths,12);assert.equal(merged.usage,'Supplied usage');assert.equal(merged.photo,photo);assert.equal(merged.originalPhoto,originalPhoto);assert.equal(merged.imageUrl,'https://old/image');assert.equal(merged.imageSource,'https://old/page');
  const empty=record('empty',{photo:null,imageUrl:'https://failed/image',imageSource:'https://failed/page',cost:0});
  const filled=resolveProductEntries(planProductEntries([incoming],[empty]),{0:'keep'}).products[0];
  assert.equal(filled.photo,replacement);assert.equal(filled.imageUrl,'https://new/image');assert.equal(filled.imageSource,'https://new/page');assert.equal(filled.originalPhoto,null);assert.equal(filled.cost,0);
});

test('distinct signatures remain separate and unrelated/old duplicates are never deleted', () => {
  const old=record('first'), duplicate=record('second'),unrelated=record('unrelated',{name:'防晒'});
  const plan=planProductEntries([record('new'),record('date',{expiryDate:'2028-08-31'}),record('opened',{status:'opened'})],[old,duplicate,unrelated]);
  const result=resolveProductEntries(plan,{0:'keep'});
  assert.equal(result.products.length,3);assert.equal(result.products[0].id,'first');
  assert.deepEqual(result.products.map(x=>x.id),['first','date','opened']);assert.equal(result.newCount,2);assert.equal(result.existingCount,1);
  assert.equal(duplicate.id,'second');assert.equal(unrelated.name,'防晒');
});

test('quantity overflow, invalid quantities, and missing choices fail before returning records', () => {
  const plan=planProductEntries([record('new',{quantity:2})],[record('old',{quantity:9998})]);
  assert.throws(()=>resolveProductEntries(plan,{0:'add'}),/9999/);
  assert.equal(resolveProductEntries(plan,{0:'keep'}).products[0].quantity,9998);
  assert.throws(()=>planProductEntries([record('bad',{quantity:0})],[]),/数量/);
  assert.throws(()=>planProductEntries([{name:' '}],[]),/名称/);
  assert.throws(()=>resolveProductEntries(plan,{0:'replace'}),/请确认/);
});

test('cartoon choices do not create duplicate identities or replace an existing explicit choice', () => {
  const old = record('old', { iconId: 'B3' }), incoming = record('new', { iconId: 'A1', quantity: 3 });
  const plan = planProductEntries([incoming], [old]);
  assert.equal(plan.collisions.length, 1);
  const kept = resolveProductEntries(plan, { 0: 'keep' }).products[0];
  assert.equal(kept.iconId, 'B3'); assert.equal(kept.quantity, 2);
  const added = resolveProductEntries(plan, { 0: 'add' }).products[0];
  assert.equal(added.iconId, 'B3'); assert.equal(added.quantity, 5);
  const filled = resolveProductEntries(planProductEntries([incoming], [record('empty')]), { 0: 'keep' }).products[0];
  assert.equal(filled.iconId, 'A1'); assert.equal(filled.quantity, 2);
  const invalid = resolveProductEntries(planProductEntries([record('bad', { iconId: 'A9' })], [record('empty')]), { 0: 'keep' }).products[0];
  assert.equal(invalid.iconId, undefined);
});

test('custom colors do not split identities or overwrite the existing chosen color', () => {
  const old = record('old', { iconId: 'B3', iconColor: '#aabbcc' });
  const incoming = record('new', { iconId: 'A1', iconColor: '#ff8800', quantity: 3 });
  const plan = planProductEntries([incoming], [old]);
  assert.equal(plan.collisions.length, 1);
  for (const choice of ['keep', 'add']) {
    const merged = resolveProductEntries(plan, { 0: choice }).products[0];
    assert.equal(merged.iconColor, '#aabbcc');
    assert.equal(merged.iconId, 'B3');
    assert.equal(merged.quantity, choice === 'add' ? 5 : 2);
  }
  assert.equal(old.iconColor, '#aabbcc');
  assert.equal(incoming.iconColor, '#ff8800');
});

test('only missing custom colors are enriched, independently of the cartoon choice', () => {
  const incoming = record('new', { iconId: '', iconColor: '#ABCDEF' });
  for (const oldColor of [undefined, null, '', ' ']) {
    const old = record('old', { iconId: 'B3', iconColor: oldColor });
    const merged = resolveProductEntries(planProductEntries([incoming], [old]), { 0: 'keep' }).products[0];
    assert.equal(merged.iconColor, '#abcdef');
    assert.equal(merged.iconId, 'B3');
  }
  for (const incomingColor of ['', undefined, 'red', '#abc', '#12345678', 'url(https://example.invalid)']) {
    const old = record('old');
    const merged = resolveProductEntries(planProductEntries([record('new', { iconColor: incomingColor })], [old]), { 0: 'keep' }).products[0];
    assert.equal(merged.iconColor, undefined);
  }
  const malformedOld = record('old', { iconColor: 'bad legacy value' });
  assert.equal(resolveProductEntries(planProductEntries([incoming], [malformedOld]), { 0: 'keep' }).products[0].iconColor, 'bad legacy value');
});

test('within-batch enrichment keeps the first explicit color and retains colors on new records', () => {
  const incoming = [record('first', { iconId: 'A2' }), record('second', { iconColor: '#5588aa' }), record('third', { iconColor: '#ff8800' })];
  const merged = resolveProductEntries(planProductEntries(incoming, []), { 1: 'keep', 2: 'add' }).products[0];
  assert.equal(merged.iconColor, '#5588aa'); assert.equal(merged.iconId, 'A2'); assert.equal(merged.quantity, 4);
  const standalone = record('standalone', { iconColor: '#123456' });
  assert.equal(resolveProductEntries(planProductEntries([standalone], [])).products[0].iconColor, '#123456');
});
