import { LIMITS } from "./limits.ts";

export type ImageType = "image/png" | "image/jpeg" | "image/webp";
export interface ImageInfo {
  type: ImageType;
  width: number;
  height: number;
}

export class ImportError extends Error {}

/**
 * Identify an image from its bytes and read its size from the header, before anything
 * decodes it. File names and MIME types are not trusted. SVG is not accepted, because it can
 * contain scripts and external references.
 */
export function inspectImage(bytes: Uint8Array): ImageInfo {
  if (bytes.length > LIMITS.imageBytes) {
    throw new ImportError(`is larger than ${LIMITS.imageBytes / 1024 / 1024} MB`);
  }
  const info = png(bytes) ?? jpeg(bytes) ?? webp(bytes);
  if (!info) throw new ImportError("is not a readable PNG, JPEG or WebP image");
  const { width, height } = info;
  if (width < 1 || height < 1) throw new ImportError("has no pixels");
  if (
    width > LIMITS.imageSide ||
    height > LIMITS.imageSide ||
    width * height > LIMITS.imagePixels
  ) {
    throw new ImportError(
      `is ${width}×${height} pixels; the limit is ${LIMITS.imageSide} per side and ` +
        `${LIMITS.imagePixels / 1_000_000} megapixels`,
    );
  }
  return info;
}

const ascii = (b: Uint8Array, at: number, text: string) =>
  b.length >= at + text.length && [...text].every((c, i) => b[at + i] === c.charCodeAt(0));

function png(b: Uint8Array): ImageInfo | null {
  const magic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 33 || !magic.every((v, i) => b[i] === v) || !ascii(b, 12, "IHDR")) return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { type: "image/png", width: view.getUint32(16), height: view.getUint32(20) };
}

function jpeg(b: Uint8Array): ImageInfo | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let at = 2;
  while (at + 9 < b.length) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1] ?? 0;
    if (marker === 0xff) {
      at += 1; // fill byte
      continue;
    }
    // SOF0-SOF15 hold the size; C4, C8 and CC are other segments in the same range.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { type: "image/jpeg", height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
    }
    if (marker === 0xda || marker === 0xd9) return null;
    const length = view.getUint16(at + 2);
    if (length < 2) return null;
    at += 2 + length;
  }
  return null;
}

function webp(b: Uint8Array): ImageInfo | null {
  if (b.length < 30 || !ascii(b, 0, "RIFF") || !ascii(b, 8, "WEBP")) return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const type = "image/webp";
  if (ascii(b, 12, "VP8 ")) {
    return { type, width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
  }
  if (ascii(b, 12, "VP8L")) {
    const bits = view.getUint32(21, true);
    return { type, width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (ascii(b, 12, "VP8X")) {
    const u24 = (i: number) => view.getUint16(i, true) | ((b[i + 2] ?? 0) << 16);
    return { type, width: u24(24) + 1, height: u24(27) + 1 };
  }
  return null;
}

export function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
}

export function fromBase64(data: string): Uint8Array<ArrayBuffer> {
  const text = atob(data);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}
