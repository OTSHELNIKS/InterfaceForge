import jpeg from 'jpeg-js';

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PIXELS = 12_000_000;
const MAX_SIDE = 6000;

// Decode to pixels and discard all source metadata. jpeg-js enforces limits
// before allocating decoder buffers; MIME, suffix and JPEG magic alone aren't enough.
export function processJpeg(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4 || bytes.length > MAX_BYTES ||
      bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) {
    throw new Error('invalid_jpeg');
  }
  const decoded = jpeg.decode(bytes, {
    useTArray: true, formatAsRGBA: true, maxResolutionInMP: 12,
    maxMemoryUsageInMB: 160, tolerantDecoding: false,
  });
  if (!decoded.width || !decoded.height || decoded.width > MAX_SIDE || decoded.height > MAX_SIDE ||
      decoded.width * decoded.height > MAX_PIXELS) throw new Error('image_dimensions');
  // jpeg-js exposes EXIF and comments as extra properties; do not pass them
  // to its encoder even when no resize is needed.
  const orientation = readOrientation(decoded.exifBuffer);
  const image = resizeOriented({width: decoded.width, height: decoded.height, data: decoded.data}, 3000, orientation);
  const preview = resizeOriented(image, 800, 1);
  return {
    width: image.width, height: image.height,
    image: jpeg.encode(image, 88).data,
    preview: jpeg.encode(preview, 78).data,
  };
}

// jpeg-js returns APP1 Exif bytes starting with the final zero in "Exif\0\0".
// Parse only the bounded TIFF IFD0 orientation tag; never preserve the metadata.
export function readOrientation(exif) {
  if (!exif) return 1;
  const start = exif[0] === 0 ? 1 : 0;
  if (exif.length < start + 8) throw new Error('invalid_exif');
  const view = new DataView(exif.buffer, exif.byteOffset, exif.byteLength);
  const marker = view.getUint16(start);
  if (marker !== 0x4949 && marker !== 0x4d4d) throw new Error('invalid_exif');
  const little = marker === 0x4949;
  if (view.getUint16(start + 2, little) !== 42) throw new Error('invalid_exif');
  const relative = view.getUint32(start + 4, little);
  const offset = start + relative;
  if (relative < 8 || offset + 2 > exif.length) throw new Error('invalid_exif');
  const count = view.getUint16(offset, little);
  if (offset + 2 + count * 12 + 4 > exif.length) throw new Error('invalid_exif');
  let orientation = 1, seen = false;
  for (let i = 0; i < count; i++) {
    const entry = offset + 2 + i * 12;
    if (view.getUint16(entry, little) !== 0x0112) continue;
    if (seen || view.getUint16(entry + 2, little) !== 3 || view.getUint32(entry + 4, little) !== 1) throw new Error('invalid_exif');
    orientation = view.getUint16(entry + 8, little); seen = true;
    if (orientation < 1 || orientation > 8) throw new Error('invalid_exif');
  }
  return orientation;
}

// Apply orientation while scaling to avoid allocating a second full-sized frame.
export function resizeOriented(source, maxSide, orientation) {
  const swapped = orientation >= 5;
  const orientedWidth = swapped ? source.height : source.width;
  const orientedHeight = swapped ? source.width : source.height;
  const scale = Math.min(1, maxSide / Math.max(orientedWidth, orientedHeight));
  const width = Math.max(1, Math.round(orientedWidth * scale));
  const height = Math.max(1, Math.round(orientedHeight * scale));
  if (orientation === 1 && width === source.width && height === source.height) return source;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const ox = Math.floor(x * orientedWidth / width), oy = Math.floor(y * orientedHeight / height);
    let sx, sy;
    switch (orientation) {
      case 2: sx = source.width - 1 - ox; sy = oy; break;
      case 3: sx = source.width - 1 - ox; sy = source.height - 1 - oy; break;
      case 4: sx = ox; sy = source.height - 1 - oy; break;
      case 5: sx = oy; sy = ox; break;
      case 6: sx = oy; sy = source.height - 1 - ox; break;
      case 7: sx = source.width - 1 - oy; sy = source.height - 1 - ox; break;
      case 8: sx = source.width - 1 - oy; sy = ox; break;
      default: sx = ox; sy = oy;
    }
    const src = (sy * source.width + sx) * 4, dst = (y * width + x) * 4;
    data[dst] = source.data[src]; data[dst + 1] = source.data[src + 1];
    data[dst + 2] = source.data[src + 2]; data[dst + 3] = 255;
  }
  return {width, height, data};
}
