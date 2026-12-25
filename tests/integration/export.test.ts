import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApi, type Api } from "../../server/api.ts";
import { png } from "../helpers.ts";

const work = mkdtempSync(join(tmpdir(), "reel-test-"));
let api: Api;
let server: Server;
let base: string;

const jpegFrame = (width: number, height: number) =>
  execFileSync("ffmpeg", [
    ...["-v", "error", "-f", "lavfi", "-i", `color=c=0x2060c0:s=${width}x${height}`],
    ...["-frames:v", "1", "-f", "image2pipe", "-c:v", "mjpeg", "pipe:1"],
  ]);

const leftovers = () => readdirSync(tmpdir()).filter((n) => n.startsWith("release-reel-"));
let before: string[];

beforeAll(async () => {
  before = leftovers();
  api = createApi();
  server = createServer((req, res) => {
    void api.handle(req, res).then((handled) => handled || res.writeHead(418).end());
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await api.close();
  server.close();
  rmSync(work, { recursive: true });
});

const post = (path: string, body?: BodyInit) =>
  fetch(base + path, { method: "POST", headers: { "x-release-reel": "1" }, ...(body ? { body } : {}) });
const start = async (settings: object) => {
  const response = await post("/api/exports", JSON.stringify(settings));
  return { status: response.status, ...((await response.json()) as { id?: string; error?: string }) };
};
const remove = (id = "") =>
  fetch(`${base}/api/exports/${id}`, { method: "DELETE", headers: { "x-release-reel": "1" } });

function probe(file: string) {
  const out = execFileSync("ffprobe", [
    ...["-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", file],
  ]);
  const data = JSON.parse(out.toString()) as {
    streams: { codec_name: string; width: number; height: number; pix_fmt: string; nb_read_frames: string }[];
    format: { duration: string };
  };
  return { stream: data.streams[0], duration: Number(data.format.duration), streams: data.streams.length };
}

describe("export", () => {
  it.each(["mp4", "gif"] as const)("makes a playable %s", async (format) => {
    const [width, height, fps, frames] = [320, 180, 10, 25];
    const { id, status } = await start({ format, width, height, fps, frames });
    expect(status).toBe(201);
    const blue = jpegFrame(width, height);
    for (let i = 0; i < frames; i++) {
      const frame = format === "mp4" ? blue : png(width, height, [i * 10, 90, 160]);
      expect((await post(`/api/exports/${id}/frames`, new Uint8Array(frame))).status).toBe(200);
    }
    expect((await fetch(`${base}/api/exports/${id}/file`)).status).toBe(404); // not finished
    const finish = await post(`/api/exports/${id}/finish`);
    expect(finish.status).toBe(200);
    const { bytes } = (await finish.json()) as { bytes: number };
    const file = await fetch(`${base}/api/exports/${id}/file`);
    expect(file.headers.get("content-type")).toBe(format === "mp4" ? "video/mp4" : "image/gif");
    const data = Buffer.from(await file.arrayBuffer());
    expect(data.length).toBe(bytes);
    const path = join(work, `out.${format}`);
    writeFileSync(path, data);
    const { stream, duration, streams } = probe(path);
    expect(streams).toBe(1);
    expect(stream).toMatchObject({ codec_name: format === "mp4" ? "h264" : "gif", width, height });
    expect(Number(stream?.nb_read_frames)).toBe(frames);
    expect(duration).toBeCloseTo(frames / fps, 1);
    if (format === "mp4") {
      expect(stream?.pix_fmt).toBe("yuv420p"); // plays everywhere
      const rgb = execFileSync("ffmpeg", [
        ...["-v", "error", "-i", path, "-frames:v", "1", "-vf", "scale=in_color_matrix=bt709"],
        ...["-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
      ]);
      [0x20, 0x60, 0xc0].forEach((v, i) => expect(Math.abs((rgb[i] ?? 0) - v)).toBeLessThan(6));
    }
    await expect.poll(leftovers).toEqual(before); // nothing is left on disk
    expect((await fetch(`${base}/api/exports/${id}/file`)).status).toBe(404);
  });

  it("ends the export when a frame is not what was announced", async () => {
    const settings = { format: "gif", width: 64, height: 64, fps: 10, frames: 2 };
    for (const bad of [png(32, 64), Buffer.from("#EXTM3U\nfile:///etc/passwd"), jpegFrame(64, 64)]) {
      const { id } = await start(settings);
      expect((await post(`/api/exports/${id}/frames`, new Uint8Array(bad))).ok).toBe(false);
      expect((await post(`/api/exports/${id}/finish`)).status).toBe(404);
    }
    await expect.poll(leftovers).toEqual(before);
  });

  it("does not finish with missing frames, and cancels cleanly", async () => {
    const settings = { format: "mp4", width: 64, height: 64, fps: 10, frames: 5 };
    const first = await start(settings);
    expect((await post(`/api/exports/${first.id}/finish`)).status).toBe(500);
    const second = await start(settings);
    await post(`/api/exports/${second.id}/frames`, new Uint8Array(jpegFrame(64, 64)));
    expect((await remove(second.id)).status).toBe(200);
    await expect.poll(leftovers).toEqual(before);
  });

  it("limits the number of exports and the size of requests", async () => {
    const settings = { format: "mp4", width: 64, height: 64, fps: 10, frames: 5 };
    const [a, b] = [await start(settings), await start(settings)];
    expect((await start(settings)).status).toBe(429);
    await Promise.all([remove(a.id), remove(b.id)]);
    expect((await start({ ...settings, note: "x".repeat(20_000) })).status).toBe(413);
    expect((await start({ ...settings, width: 63 })).status).toBe(400);
  });
});

describe("access", () => {
  const raw = (headers: Record<string, string>, method = "GET", path = "/api/health") =>
    new Promise<number>((resolve, reject) => {
      const req = request(base + path, { method, headers }, (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      });
      req.on("error", reject).end();
    });

  it("only answers the editor on this computer", async () => {
    const host = new URL(base).host;
    expect(await raw({})).toBe(200);
    expect(await raw({ host: "evil.example" })).toBe(403); // DNS rebinding
    expect(await raw({ host: "localhost.evil.example" })).toBe(403);
    expect(await raw({ host, origin: "https://evil.example" })).toBe(403);
    expect(await raw({ host, origin: "null" })).toBe(403);
    expect(await raw({ host }, "POST", "/api/exports")).toBe(403); // no custom header
    expect(await raw({ host, "x-release-reel": "1" }, "POST", "/api/exports/..%2f..%2fx")).toBe(404);
  });

  it("reports a missing FFmpeg", async () => {
    const { findFfmpeg } = await import("../../server/ffmpeg.ts");
    expect(await findFfmpeg(join(work, "no-such-ffmpeg"))).toBeNull();
  });
});
