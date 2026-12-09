import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCategoryBatch,categoryUpdate} from '../dist/category-batch.mjs';
import {expiryInfo} from '../dist/domain.mjs';
const row={id:'one',name:'Product',brand:'Brand',category:'其他',packSize:'sample',quantity:2,cost:5,currency:'AUD',giftSource:'',status:'opened',openedDate:'',paoMonths:null,iconId:'A3',iconColor:'#aabbcc',photo:new Blob(['photo']),notes:'keep'};
test('category changes preserve sample format, explicit cartoon choice and all other current fields',()=>{
 const latest={...row,cost:6};const result=categoryUpdate(latest,row,'精华','2030-01-01T07:00:00Z');assert.equal(result.category,'精华');
 for(const key of Object.keys(latest).filter(k=>k!=='category'))assert.equal(result[key],latest[key]);
 assert.equal(categoryUpdate({...row,category:'精华'},{...row,category:'精华'},'精华','now'),null);
});
test('invalid or stale batch categorization is rejected',()=>{
 for(const args of [[[],'精华'],[[row,row],'精华'],[[row],'bad']])assert.throws(()=>validateCategoryBatch(...args));
 for(const value of [null,{...row,category:'面霜'},{...row,volume:'30 mL'}])assert.throws(()=>categoryUpdate(value,row,'精华','now'));
});
test('undated samples never request dates, while supplied sample dates still calculate expiry',()=>{
 for(const status of ['opened','unopened','finished'])assert.equal(expiryInfo({...row,status},'2030-01-01').incomplete,false);
 assert.equal(expiryInfo({...row,packSize:'full'},'2030-01-01').incomplete,true);
 assert.equal(expiryInfo({...row,expiryDate:'2028-05'},'2030-01-01').deadline,'2028-05');
 assert.equal(expiryInfo({...row,expiryDate:'2026-11'},'2030-01-01').state,'expired');
 assert.equal(expiryInfo({...row,openedDate:'2026-11',paoMonths:3},'2030-01-01').deadline,'2027-02');
});
