import { describe, expect, it } from "vitest";
import { fromBase64, inspectImage, toBase64 } from "../../src/core/image.ts";
import { LIMITS } from "../../src/core/limits.ts";
import { png, pngFile } from "../helpers.ts";

const jpeg = (...middle: number[]) =>
  new Uint8Array([0xff, 0xd8, ...middle, 0xff, 0xc0, 0, 17, 8, 0x01, 0x2c, 0x02, 0x80, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

const riff = (kind: string, at: number, bytes: number[]) => {
  const b = new Uint8Array(40);
  b.set(new TextEncoder().encode("RIFF"), 0);
  b.set(new TextEncoder().encode(`WEBP${kind}`), 8);
  b.set(bytes, at);
  return b;
};

describe("inspectImage", () => {
  it("reads PNG, JPEG and WebP sizes from the header", () => {
    expect(inspectImage(png(3, 2))).toEqual({ type: "image/png", width: 3, height: 2 });
    expect(inspectImage(jpeg())).toEqual({ type: "image/jpeg", width: 640, height: 300 });
    // An APP1 segment and a fill byte before the size
    expect(inspectImage(jpeg(0xff, 0xe1, 0, 4, 9, 9, 0xff))).toMatchObject({ width: 640, height: 300 });
    expect(inspectImage(riff("VP8 ", 26, [0x80, 0x02, 0x2c, 0x01]))).toMatchObject({ width: 640, height: 300 });
    expect(inspectImage(riff("VP8X", 24, [0x7f, 0x02, 0, 0x2b, 0x01, 0]))).toMatchObject({ width: 640, height: 300 });
    const bits = 639 | (299 << 14);
    expect(
      inspectImage(riff("VP8L", 21, [bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >> 24) & 255])),
    ).toMatchObject({ width: 640, height: 300 });
  });

  it("refuses other files whatever they are called", () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
    for (const bytes of [svg, new Uint8Array(), new Uint8Array(100), png(3, 2).subarray(0, 20), jpeg().subarray(0, 8)]) {
      expect(() => inspectImage(bytes)).toThrow(/not a readable/);
    }
  });

  it("refuses huge images before they are decoded", () => {
    expect(() => inspectImage(pngFile(100_000, 100_000, Buffer.alloc(0)))).toThrow(/limit/);
    expect(() => inspectImage(pngFile(8000, 8000, Buffer.alloc(0)))).toThrow(/megapixels/);
    expect(() => inspectImage(pngFile(0, 5, Buffer.alloc(0)))).toThrow(/no pixels/);
    expect(() => inspectImage(new Uint8Array(LIMITS.imageBytes + 1))).toThrow(/larger than 15 MB/);
  });
});

it("base64 round trip", () => {
  const bytes = Uint8Array.from({ length: 70_000 }, (_, i) => i % 256);
  expect(fromBase64(toBase64(bytes))).toEqual(bytes);
});
