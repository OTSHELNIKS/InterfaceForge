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
  const input = jpeg.encode({width: 4, height: 4, data: new Uint8Array(64).fill(120), exifBuffer: Buffer.concat([exif(1), Buffer.from('sensitive-private-data')]), comments: ['private-comment']}, 80).data;
  assert.match(Buffer.from(input).toString('latin1'), /sensitive-private-data/);
  const out = processJpeg(input);
  for (const result of [out.image, out.preview]) {
    assert.doesNotMatch(Buffer.from(result).toString('latin1'), /sensitive-private-data|private-comment/);
    assert.equal(jpeg.decode(result).exifBuffer, undefined);
  }
});

function exif(orientation, little = true) {
  const bytes = Buffer.alloc(32); bytes.write('Exif\0\0', 0, 'binary');
  const p = 6; bytes.write(little ? 'II' : 'MM', p);
  const w16 = (v, o) => little ? bytes.writeUInt16LE(v, o) : bytes.writeUInt16BE(v, o);
  const w32 = (v, o) => little ? bytes.writeUInt32LE(v, o) : bytes.writeUInt32BE(v, o);
  w16(42, p + 2); w32(8, p + 4); w16(1, p + 8);
  w16(0x112, p + 10); w16(3, p + 12); w32(1, p + 14); w16(orientation, p + 18); w32(0, p + 22);
  return bytes;
}
test('handles all eight EXIF orientations and strips metadata', async () => {
  const {readOrientation, resizeOriented} = await import('./image.mjs');
  const source = {width: 3, height: 2, data: Uint8Array.from([1,0,0,255,2,0,0,255,3,0,0,255,4,0,0,255,5,0,0,255,6,0,0,255])};
  const expected = [[1,2,3,4,5,6],[3,2,1,6,5,4],[6,5,4,3,2,1],[4,5,6,1,2,3],[1,4,2,5,3,6],[4,1,5,2,6,3],[6,3,5,2,4,1],[3,6,2,5,1,4]];
  for (let o=1; o<=8; o++) for (const little of [true,false]) {
    const img = jpeg.encode({...source, exifBuffer: exif(o,little)}, 80).data;
    const decoded = jpeg.decode(img, {useTArray: true});
    assert.equal(readOrientation(decoded.exifBuffer), o);
    const transformed = resizeOriented(source,3000,o);
    assert.equal(transformed.width, o >= 5 ? 2 : 3);
    assert.deepEqual(Array.from(transformed.data).filter((_,i) => i % 4 === 0), expected[o-1]);
    const result = processJpeg(img);
    assert.equal(result.width, o >= 5 ? 2 : 3);
    assert.equal(result.height, o >= 5 ? 3 : 2);
    assert.equal(jpeg.decode(result.image).exifBuffer, undefined);
  }
});
test('rejects corrupt EXIF instead of guessing the orientation', async () => {
  const {readOrientation} = await import('./image.mjs');
  assert.throws(() => readOrientation(Uint8Array.from([0,73,73])));
  const bytes = exif(6).subarray(5); bytes[5] = 0xff; bytes[6] = 0xff; bytes[7] = 0xff; bytes[8] = 0xff;
  assert.throws(() => readOrientation(bytes));
});
