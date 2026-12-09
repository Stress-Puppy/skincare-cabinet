import test from 'node:test';
import assert from 'node:assert/strict';
import { iconArt, productArt, heroArt } from '../dist/illustrations.mjs';
import { parseIconColor, iconColorChoices } from '../dist/icon-colors.mjs';

test('optional colours accept only six-digit hex and preserve legacy original colours', () => {
  for (const value of [undefined, null, '']) assert.equal(parseIconColor(value), '');
  assert.equal(parseIconColor('#F2C2CF'), '#f2c2cf');
  for (const value of ['red', '#abc', '#123456ff', '#12345g', 123456, {}, '\" onload=\"alert(1)']) {
    assert.equal(parseIconColor(value), null);
    assert.equal(iconArt('A1', value), iconArt('A1'));
  }
  assert.equal(productArt('面霜'), iconArt('A4'));
});

test('recolouring all silhouettes changes paint only, preserving labels, shape and transparent background', () => {
  const geometry = svg => svg.replace(/ data-art-color="[^"]*"/g, '').replace(/\b(fill|stroke)="#[\da-f]{6}"/gi, '$1="PAINT"');
  const hero = heroArt();
  for (const family of ['A', 'B']) for (let i = 1; i <= 8; i++) {
    const id = `${family}${i}`, original = iconArt(id);
    for (const value of [...iconColorChoices.map(item => item.value), '#123456', '#000000', '#ffffff']) {
      const coloured = iconArt(id, value);
      assert.ok(coloured.includes(`fill="${value}"`), `${id} body ${value}`);
      assert.equal(geometry(coloured), geometry(original), `${id} geometry ${value}`);
      assert.equal((coloured.match(/fill="#fffaf1"/g) || []).length, (original.match(/fill="#fffaf1"/g) || []).length, `${id} labels`);
      assert.equal(iconArt(id, ''), original);
    }
  }
  assert.equal(heroArt(), hero, 'product colour changes must not recolour the homepage artwork');
  assert.equal(productArt('身体乳', '#123456'), iconArt('A4', '#123456'));
});
