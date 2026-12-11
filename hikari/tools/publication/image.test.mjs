import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { processJpeg } from './image.mjs';

test('re-encodes an image into distinct bounded derivatives', () => {
  const src = jpeg.encode({width: 1000, height: 500, data: new Uint8Array(1000 * 500 * 4).fill(128)}, 90).data;
  const out = processJpeg(src);
  assert.equal(out.width, 1000); assert.equal(out.height, 500);
  assert.equal(jpeg.decode(out.preview).width, 800);
  assert.equal(jpeg.decode(out.preview).height, 400);
  assert.equal(jpeg.decode(out.image).width, 1000);
  assert.notDeepEqual(out.preview, src);
});
test('rejects fake, malformed, truncated, and oversized input', () => {
  for (const data of [new Uint8Array(), Uint8Array.from([255,216,255,217]), Uint8Array.from([255,216,1,2]), new Uint8Array(10 * 1024 * 1024 + 1)]) {
    assert.throws(() => processJpeg(data));
  }
});
test('works on real catalog jpeg without copying appended bytes', () => {
  const bytes = readFileSync('../../assets/wallpapers/ai-no-kawa_l.jpg');
  const out = processJpeg(bytes);
  assert.ok(out.width <= 3000 && out.height <= 3000);
  assert.ok(jpeg.decode(out.preview).width <= 800);
  assert.throws(() => processJpeg(Buffer.concat([bytes, Buffer.from('extra')])));
});

test('strips EXIF and comments even when no resize occurs', () => {
  const input = jpeg.encode({width: 4, height: 4, data: new Uint8Array(64).fill(120), exifBuffer: Buffer.from('Exif\0\0sensitive-private-data'), comments: ['private-comment']}, 80).data;
  assert.match(Buffer.from(input).toString('latin1'), /sensitive-private-data/);
  const out = processJpeg(input);
  for (const result of [out.image, out.preview]) {
    assert.doesNotMatch(Buffer.from(result).toString('latin1'), /sensitive-private-data|private-comment/);
    assert.equal(jpeg.decode(result).exifBuffer, undefined);
  }
});
