import test from 'node:test';
import assert from 'node:assert/strict';
import {canMarkSample, validateSampleBatch, sampleUpdate} from '../dist/sample-batch.mjs';
const row={id:'one',name:'Example',brand:'Brand',volume:'15 mL',quantity:3,packSize:'full',cost:20,currency:'CNY',giftSource:'',category:'精华',status:'opened',openedDate:'2026-11',paoMonths:12,iconId:'A3',iconColor:'#112233',notes:'保留',photo:new Blob(['photo']),appliedSourceUpdates:['prior']};
test('sample marking includes paid products and preserves every unrelated latest field',()=>{
  assert.equal(canMarkSample(row),true);
  const current={...row,cost:32,notes:'new note'};
  const updated=sampleUpdate(current,row,'2030-01-01T06:00:00Z');
  assert.equal(updated.packSize,'sample');
  for(const key of Object.keys(current).filter(k=>k!=='packSize'))assert.equal(updated[key],current[key]);
  assert.equal(row.packSize,'full');
  assert.equal(canMarkSample({...row,packSize:'sample'}),false);
});
test('sample batch rejects empty, duplicate and already marked selections',()=>{
  for(const input of [[],null,[row,row],[{...row,packSize:'sample'}],[{...row,id:''}]])assert.throws(()=>validateSampleBatch(input));
  assert.deepEqual(validateSampleBatch([row]),[row]);
});
test('sample update rejects deleted or changed identities and package choices before writing',()=>{
  for(const current of [null,{...row,packSize:'sample'},{...row,packSize:''},{...row,volume:'30 mL'},{...row,name:'Another'}])assert.throws(()=>sampleUpdate(current,row,'2030-01-01T06:00:00Z'));
});
