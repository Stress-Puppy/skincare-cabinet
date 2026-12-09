import test from 'node:test';
import assert from 'node:assert/strict';
import {iconArt,productArt} from '../dist/illustrations.mjs';
import {iconChoices,parseIconId,isValidIconId} from '../dist/icon-picker.mjs';
import {categoryIconIds} from '../dist/category-icons.mjs';
test('lipstick is a separate selectable icon and the lip-balm default without replacing the ampoule',()=>{
 assert.equal(categoryIconIds.润唇膏,'C1');assert.equal(parseIconId('C1'),'C1');assert.equal(isValidIconId('C2'),false);assert.ok(iconChoices.some(c=>c.id==='C1'));
 assert.match(productArt('润唇膏'),/data-art-id="C1"/);assert.match(iconArt('B3'),/data-art-id="B3"/);assert.notEqual(iconArt('C1'),iconArt('B3'));
 assert.match(iconArt('C1','#b6d9ca'),/data-art-color="#b6d9ca"/);assert.match(iconArt('C1','#b6d9ca'),/fill="#b6d9ca"/);
});
