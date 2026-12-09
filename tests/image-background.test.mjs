import test from 'node:test';
import assert from 'node:assert/strict';
import { cropSolidMargins, removeSolidBackground } from '../dist/image-background.mjs';

function scene(background = [255,255,255,255], width = 100, height = 120) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(background, i);
  return {data,width,height};
}
function rect(image, x, y, w, h, color) {
  for (let yy=y;yy<y+h;yy++) for (let xx=x;xx<x+w;xx++) image.data.set(color,(yy*image.width+xx)*4);
}
const pixel = (image,x,y) => [...image.data.slice((y*image.width+x)*4,(y*image.width+x)*4+4)];
function assertExactRectangle(input, output) {
  for(let y=0;y<output.height;y++) for(let x=0;x<output.width;x++)
    assert.deepEqual(pixel(output,x,y),pixel(input,x+output.offsetX,y+output.offsetY));
}
test('crops rectangular white margins while preserving every retained RGBA pixel', () => {
  const input=scene();rect(input,35,25,30,75,[100,100,100,255]);rect(input,38,28,24,69,[255,255,255,255]);
  const original=input.data.slice(),out=cropSolidMargins(input);
  assert.equal(out.removed,true);assert.ok(out.width<input.width&&out.height<input.height);
  assert.deepEqual(pixel(out,0,0),[255,255,255,255]);
  assertExactRectangle(input,out);assert.deepEqual(input.data,original);
  assert.equal(removeSolidBackground,cropSolidMargins);
});
test('very pale foreground is retained without holes or transparency changes', () => {
  const input=scene();rect(input,20,20,60,80,[254,254,254,255]);rect(input,35,35,30,50,[255,255,255,255]);rect(input,45,60,12,8,[50,120,180,255]);
  const out=cropSolidMargins(input);assert.equal(out.removed,true);
  assert.ok(out.offsetX<=12&&out.offsetY<=12,'pale boundary plus safety padding retained');
  assertExactRectangle(input,out);
  for(let i=3;i<out.data.length;i+=4)assert.equal(out.data[i],255);
});
test('uncertain gradients, noisy borders and edge-touching products stay intact', () => {
  const gradient=scene();for(let y=0;y<gradient.height;y++)for(let x=0;x<gradient.width;x++)gradient.data.set([250+x%6,250+y%6,255,255],(y*gradient.width+x)*4);
  assert.equal(cropSolidMargins(gradient).removed,false);
  const noisy=scene();rect(noisy,0,0,1,1,[254,255,255,255]);rect(noisy,30,25,40,70,[100,100,100,255]);assert.equal(cropSolidMargins(noisy).removed,false);
  const clipped=scene();rect(clipped,0,20,40,70,[70,70,70,255]);assert.equal(cropSolidMargins(clipped).removed,false);
});
test('already transparent margins can crop without changing existing alpha or RGB', () => {
  const input=scene([12,20,30,0]);rect(input,35,25,30,75,[200,180,200,255]);rect(input,38,30,6,60,[150,180,200,70]);
  const out=cropSolidMargins(input);assert.equal(out.removed,true);assertExactRectangle(input,out);
});
test('empty backdrops, tiny noise, invalid and small buffers remain unchanged', () => {
  const empty=scene();assert.equal(cropSolidMargins(empty).data,empty.data);
  const noise=scene();rect(noise,50,50,2,2,[0,0,0,255]);assert.equal(cropSolidMargins(noise).removed,false);
  assert.equal(cropSolidMargins(scene([255,255,255,255],4,4)).removed,false);
  assert.equal(cropSolidMargins({data:new Uint8ClampedArray(7),width:100,height:100}).removed,false);
});
