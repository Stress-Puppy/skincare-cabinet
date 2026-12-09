import test from 'node:test';
import assert from 'node:assert/strict';
import {formatProductName, chineseProductName} from '../dist/product-name.mjs';
import {productIdentity} from '../dist/product-identity.mjs';
import {brandGroups} from '../dist/brands.mjs';
import {findPhotoRepairs} from '../dist/photo-repair.mjs';

test('bilingual names retain original wording with Chinese first, and cards use Chinese alone',()=>{
 for(const [old,expected,short] of [
  ['SkinActive Micellar Cleansing Water All-in-1 Sensitive Skin（敏感肌多效卸妆水）','敏感肌多效卸妆水（SkinActive Micellar Cleansing Water All-in-1 Sensitive Skin）','敏感肌多效卸妆水'],
  ['Cicaplast B5 Spray (B5舒缓修护喷雾)','B5舒缓修护喷雾（Cicaplast B5 Spray）','B5舒缓修护喷雾'],
  ['Serum (Version 2)（精华（保湿型））','精华（保湿型）（Serum (Version 2)）','精华（保湿型）'],
  ['Cream（保湿霜） 50 mL','保湿霜（Cream 50 mL）','保湿霜'],
  ['重组胶原蛋白面膜（胶原大膜王3.0）','重组胶原蛋白面膜（胶原大膜王3.0）','重组胶原蛋白面膜（胶原大膜王3.0）'],
  ['Untranslated Product','Untranslated Product','Untranslated Product'],
  ['Cream（保湿霜','Cream（保湿霜','Cream（保湿霜']]){
  assert.equal(formatProductName(old),expected);assert.equal(formatProductName(expected),expected);
  assert.equal(chineseProductName(old),short);assert.equal(chineseProductName(expected),short);
 }
});
test('changing bilingual order preserves duplicate matching, brand grouping and exact photo repair',()=>{
 const old={id:'old',brand:'Test',name:'Cream（保湿霜）',volume:'50 mL',expiryDate:'2028-06',status:'unopened',packSize:'full'};
 const reordered={...old,id:'new',name:'保湿霜（Cream）'};
 assert.equal(productIdentity(old),productIdentity(reordered));assert.notEqual(productIdentity(old),productIdentity({...reordered,volume:'15 mL'}));
 assert.equal(brandGroups([old,reordered])[0].productCount,1);
 assert.equal(findPhotoRepairs([reordered],[{...old,imageUrl:'https://example.com/a.png'}]).length,1);
 assert.equal(old.name,'Cream（保湿霜）');
});
