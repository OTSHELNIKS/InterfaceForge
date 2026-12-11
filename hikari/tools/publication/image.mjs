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
  const image = resize({width: decoded.width, height: decoded.height, data: decoded.data}, 3000);
  const preview = resize(image, 800);
  return {
    width: image.width, height: image.height,
    image: jpeg.encode(image, 88).data,
    preview: jpeg.encode(preview, 78).data,
  };
}

function resize(source, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  if (width === source.width && height === source.height) return source;
  const data = new Uint8Array(width * height * 4);
  // Box-like nearest sampling keeps memory bounded; it does not trust any metadata.
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const src = (Math.floor(y * source.height / height) * source.width + Math.floor(x * source.width / width)) * 4;
    const dst = (y * width + x) * 4;
    data[dst] = source.data[src]; data[dst + 1] = source.data[src + 1];
    data[dst + 2] = source.data[src + 2]; data[dst + 3] = 255;
  }
  return {width, height, data};
}
