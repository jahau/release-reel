import { execFile, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { FRAME_TYPE, type ExportRequest } from "../src/core/export-settings.ts";
import { inspectImage } from "../src/core/image.ts";

const run = promisify(execFile);
const H264 = ["libx264", "libopenh264", "h264_videotoolbox", "h264_mf"] as const;
const COMMON = ["-hide_banner", "-loglevel", "error", "-nostdin", "-y"];

export interface Tools {
  path: string;
  version: string;
  h264: (typeof H264)[number] | null;
}

/** Find the installed FFmpeg. Returns null when it is missing. */
export async function findFfmpeg(path = process.env.RELEASE_REEL_FFMPEG || "ffmpeg"): Promise<Tools | null> {
  try {
    const [version, encoders] = await Promise.all([
      run(path, ["-hide_banner", "-version"], { timeout: 15_000 }),
      run(path, ["-hide_banner", "-encoders"], { timeout: 15_000 }),
    ]);
    const names = new Set(encoders.stdout.split("\n").map((l) => l.trim().split(/\s+/)[1]));
    return {
      path,
      version: /^ffmpeg version (\S+)/.exec(version.stdout)?.[1] ?? "unknown",
      h264: H264.find((e) => names.has(e)) ?? null,
    };
  } catch {
    return null;
  }
}

function h264Options(encoder: NonNullable<Tools["h264"]>, { width, height, fps }: ExportRequest) {
  if (encoder === "libx264") return ["-preset", "medium", "-crf", "18"];
  return ["-b:v", String(Math.round(width * height * fps * 0.15))];
}

/** Turns a stream of frames into one file inside a private temporary directory. */
export class Encoder {
  readonly request: ExportRequest;
  readonly output: string;
  received = 0;
  #tools: Tools;
  #dir: string;
  #child: ChildProcess;
  #current: ChildProcess;
  #done: Promise<void>;
  #closed = false;

  static async start(tools: Tools, request: ExportRequest): Promise<Encoder> {
    if (request.format === "mp4" && !tools.h264) throw new Error("this FFmpeg has no H.264 encoder");
    return new Encoder(tools, request, await mkdtemp(join(tmpdir(), "release-reel-")));
  }

  private constructor(tools: Tools, request: ExportRequest, dir: string) {
    this.#tools = tools;
    this.request = request;
    this.#dir = dir;
    this.output = join(dir, `reel.${request.format}`);
    const input = [
      ...["-protocol_whitelist", "pipe", "-f", "image2pipe", "-framerate", String(request.fps)],
      ...["-c:v", request.format === "mp4" ? "mjpeg" : "png", "-i", "pipe:0", "-an"],
    ];
    const encode =
      request.format === "mp4" && tools.h264
        ? [
            "-vf",
            "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p",
            ...["-c:v", tools.h264, ...h264Options(tools.h264, request)],
            ...["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"],
            ...["-color_range", "tv", "-movflags", "+faststart", this.output],
          ]
        : ["-c:v", "ffv1", "-pix_fmt", "bgr0", this.#master];
    this.#child = this.#current = spawn(tools.path, [...COMMON, ...input, ...encode], {
      stdio: ["pipe", "ignore", "pipe"],
    });
    this.#done = finished(this.#child);
    this.#done.catch(() => undefined); // reported by the next write() or finish()
    this.#child.stdin?.on("error", () => undefined);
  }

  /** GIFs are encoded from a lossless copy, because the palette needs a first pass. */
  get #master() {
    return join(this.#dir, "master.mkv");
  }

  /** Check a frame and pass it to FFmpeg, waiting while FFmpeg is busy. */
  async write(frame: Uint8Array): Promise<void> {
    if (this.received >= this.request.frames) throw new Error("too many frames");
    const info = inspectImage(frame);
    const { width, height, format } = this.request;
    if (info.type !== FRAME_TYPE[format] || info.width !== width || info.height !== height) {
      throw new Error("a frame has the wrong type or size");
    }
    this.received += 1;
    const stdin = this.#child.stdin;
    if (!stdin?.writable) return this.#done;
    if (!stdin.write(frame)) await Promise.race([once(stdin, "drain"), this.#done]);
  }

  async finish(): Promise<number> {
    if (this.received !== this.request.frames) throw new Error("some frames are missing");
    this.#child.stdin?.end();
    await this.#done;
    if (this.request.format === "gif") {
      const palette = join(this.#dir, "palette.png");
      await this.#pass(["-i", this.#master, "-vf", "palettegen=stats_mode=diff", palette]);
      await this.#pass([
        ...["-i", this.#master, "-i", palette],
        ...["-lavfi", "paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle"],
        ...["-loop", "0", this.output],
      ]);
    }
    return (await stat(this.output)).size;
  }

  async #pass(args: string[]): Promise<void> {
    if (this.#closed) throw new Error("cancelled");
    this.#current = spawn(this.#tools.path, [...COMMON, ...args], { stdio: ["ignore", "ignore", "pipe"] });
    await finished(this.#current);
  }

  /** Stop FFmpeg and delete everything this export created. */
  async close(): Promise<void> {
    this.#closed = true;
    if (this.#current.exitCode === null && this.#current.signalCode === null) {
      const gone = once(this.#current, "close");
      if (this.#current.kill("SIGKILL")) await gone;
    }
    await rm(this.#dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

function finished(child: ChildProcess): Promise<void> {
  return new Promise((resolve, reject) => {
    let log = "";
    child.stderr?.setEncoding("utf8").on("data", (text: string) => {
      log = (log + text).slice(-2000);
    });
    child.once("error", (error) => reject(new Error(`FFmpeg could not start: ${error.message}`)));
    child.once("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`FFmpeg stopped (${code ?? "killed"}): ${log.trim()}`)),
    );
  });
}
