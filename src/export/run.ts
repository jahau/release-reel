import { FRAME_TYPE, outputSize, type ExportFormat, type Quality } from "../core/export-settings.ts";
import { LIMITS } from "../core/limits.ts";
import type { Project } from "../core/model.ts";
import { renderFrame, type Picture, type RenderTarget } from "../core/render.ts";
import { frameCount, totalDuration } from "../core/timeline.ts";

const HEADERS = { "x-release-reel": "1" };

export interface Health {
  ffmpeg: string | null;
  mp4: boolean;
  gif: boolean;
}

export async function getHealth(): Promise<Health> {
  return (await call("/api/health", { method: "GET" })).json() as Promise<Health>;
}

async function call(path: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, headers: { ...HEADERS, ...init.headers } });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new Error("The local export server is not running.", { cause: error });
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `The export server answered with an error (${response.status}).`);
  }
  return response;
}

export function createTarget(width: number, height: number): RenderTarget & { canvas: HTMLCanvasElement } {
  const make = () => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("This browser cannot draw the video.");
    return { canvas, ctx };
  };
  const main = make();
  let layer: CanvasRenderingContext2D | undefined;
  return { ...main, width, height, layer: () => (layer ??= make().ctx) };
}

/** Why this project cannot be exported as `format`, or null when it can. */
export function exportProblem(project: Project, format: ExportFormat): string | null {
  const seconds = totalDuration(project);
  const limit = format === "gif" ? LIMITS.gifSeconds : LIMITS.totalSeconds;
  if (seconds > limit) {
    return `${format.toUpperCase()} exports can be at most ${limit} seconds; this reel is ${seconds}.`;
  }
  if (project.scenes.some((s) => s.type === "screenshot" && !s.assetId)) {
    return "Some screenshot scenes have no image yet. Choose one or delete the scene.";
  }
  return null;
}

/** Wait for `work`, but stop waiting at once when the export is cancelled. */
function unlessAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason as Error);
    if (signal.aborted) abort();
    signal.addEventListener("abort", abort, { once: true });
    void work.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

/** Draw every frame, send it to the local server and return the finished file. */
export async function exportReel(
  project: Project,
  pictures: ReadonlyMap<string, Picture>,
  format: ExportFormat,
  quality: Quality,
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const { width, height } = outputSize(project.aspect, quality.scale);
  const frames = frameCount(project, quality.fps);
  const target = createTarget(width, height);
  const draw = (n: number) => {
    renderFrame(target, project, pictures, n / quality.fps);
    return new Promise<Blob>((resolve, reject) =>
      target.canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("A frame could not be drawn."))),
        FRAME_TYPE[format],
        0.95,
      ),
    );
  };
  signal.throwIfAborted();
  // End the export at once instead of after the server's idle time, also when the tab closes.
  const end = (id: string) => call(`/api/exports/${id}`, { method: "DELETE", keepalive: true }).catch(() => undefined);

  const creating = call("/api/exports", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ format, width, height, fps: quality.fps, frames }),
  }).then((created) => created.json() as Promise<{ id: string }>);
  const { id } = await unlessAborted(creating, signal).catch((error: unknown) => {
    // The request itself is not cancelled: the id is needed to end the export on the server.
    void creating.then((late) => end(late.id)).catch(() => undefined);
    throw error;
  });
  const url = `/api/exports/${id}`;
  const leave = () => void end(id);
  window.addEventListener("pagehide", leave);
  try {
    let next = draw(0);
    next.catch(() => undefined);
    for (let n = 0; n < frames; n++) {
      const frame = await unlessAborted(next, signal); // a busy browser can take seconds
      // Draw the following frame while this one is being sent.
      const upload = call(`${url}/frames`, { method: "POST", body: frame, signal });
      if (n + 1 < frames) {
        next = draw(n + 1);
        next.catch(() => undefined);
      }
      await upload;
      onProgress(n + 1, frames);
    }
    await call(`${url}/finish`, { method: "POST", signal });
    return await (await call(`${url}/file`, { method: "GET", signal })).blob();
  } catch (error) {
    void end(id);
    throw error;
  } finally {
    window.removeEventListener("pagehide", leave);
  }
}
