import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { exportRequest } from "../src/core/export-settings.ts";
import { ImportError } from "../src/core/image.ts";
import { LIMITS } from "../src/core/limits.ts";
import { Encoder, findFfmpeg, type Tools } from "./ffmpeg.ts";

const MAX_EXPORTS = 2;
const IDLE_MS = 2 * 60_000;
const LOCAL_HOST = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/;

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface Session {
  encoder: Encoder;
  busy: boolean;
  ready: boolean;
  timer: NodeJS.Timeout;
}

export interface Api {
  /** Handles /api/ requests; returns false for everything else. */
  handle: (req: IncomingMessage, res: ServerResponse) => Promise<boolean>;
  close: () => Promise<void>;
}

/**
 * Requests must be addressed to this computer by a local name (stops DNS rebinding), and
 * changes need a custom header and a matching Origin, which other web sites cannot send.
 */
export function isTrusted(req: IncomingMessage): boolean {
  const host = req.headers.host ?? "";
  if (!LOCAL_HOST.test(host)) return false;
  const { origin } = req.headers;
  if (origin !== undefined && origin !== `http://${host}`) return false;
  return req.method === "GET" || req.headers["x-release-reel"] === "1";
}

export function createApi(find: () => Promise<Tools | null> = findFfmpeg): Api {
  const sessions = new Map<string, Session>();
  let starting = 0;

  const drop = async (id: string) => {
    const session = sessions.get(id);
    if (!session) return;
    sessions.delete(id);
    clearTimeout(session.timer);
    await session.encoder.close();
  };

  const watch = (id: string) =>
    setTimeout(() => {
      if (sessions.get(id)?.busy) return;
      void drop(id).catch(() => undefined);
    }, IDLE_MS).unref();

  /** Run one step of an export; a failed step ends the export. */
  const step = async <T>(id: string, work: (s: Session) => Promise<T>): Promise<T> => {
    const session = sessions.get(id);
    if (!session) throw new HttpError(404, "This export no longer exists.");
    if (session.busy) throw new HttpError(409, "This export is busy.");
    session.busy = true;
    clearTimeout(session.timer);
    try {
      const result = await work(session);
      session.busy = false;
      if (sessions.has(id)) session.timer = watch(id);
      return result;
    } catch (error) {
      await drop(id);
      throw error;
    }
  };

  const route = async (req: IncomingMessage, res: ServerResponse, path: string) => {
    if (path === "/api/health" && req.method === "GET") {
      const tools = await find();
      return json(res, 200, { ffmpeg: tools?.version ?? null, mp4: Boolean(tools?.h264), gif: Boolean(tools) });
    }
    if (path === "/api/exports" && req.method === "POST") {
      const parsed = exportRequest.safeParse(parseJson(await readBody(req, 10_000)));
      if (!parsed.success) throw new HttpError(400, "The export settings are not valid.");
      if (sessions.size + starting >= MAX_EXPORTS) throw new HttpError(429, "Another export is running.");
      starting += 1;
      try {
        const tools = await find();
        if (!tools) throw new HttpError(503, "FFmpeg was not found. Install it and try again.");
        const id = randomUUID();
        const encoder = await Encoder.start(tools, parsed.data);
        sessions.set(id, { encoder, busy: false, ready: false, timer: watch(id) });
        return json(res, 201, { id });
      } finally {
        starting -= 1;
      }
    }
    const match = /^\/api\/exports\/([0-9a-f-]{36})(?:\/(frames|finish|file))?$/.exec(path);
    const [, id = "", action] = match ?? [];
    if (!match) throw new HttpError(404, "Not found.");
    if (!action && req.method === "DELETE") {
      await drop(id);
      return json(res, 200, {});
    }
    if (action === "frames" && req.method === "POST") {
      await step(id, async (s) => s.encoder.write(await readBody(req, LIMITS.imageBytes)));
      return json(res, 200, {});
    }
    if (action === "finish" && req.method === "POST") {
      const bytes = await step(id, async (s) => {
        const size = await s.encoder.finish();
        s.ready = true;
        return size;
      });
      return json(res, 200, { bytes });
    }
    if (action === "file" && req.method === "GET") {
      if (!sessions.get(id)?.ready) throw new HttpError(404, "This export is not ready.");
      await step(id, async ({ encoder }) => {
        const type = encoder.request.format === "mp4" ? "video/mp4" : "image/gif";
        res.writeHead(200, { "content-type": type, ...NO_STORE });
        await pipeline(createReadStream(encoder.output), res);
      });
      return drop(id);
    }
    throw new HttpError(405, "Method not allowed.");
  };

  return {
    async handle(req, res) {
      const path = (req.url ?? "/").split("?")[0] ?? "/";
      if (!path.startsWith("/api/")) return false;
      try {
        if (!isTrusted(req)) throw new HttpError(403, "This request did not come from the editor.");
        await route(req, res, path);
      } catch (error) {
        if (res.headersSent) {
          res.destroy();
        } else {
          const known = error instanceof HttpError ? error.status : error instanceof ImportError ? 400 : 500;
          const message = error instanceof ImportError ? `A frame ${error.message}.` : String((error as Error).message);
          json(res, known, { error: message });
        }
        if (!req.complete) req.resume();
      }
      return true;
    },
    async close() {
      await Promise.all([...sessions.keys()].map(drop));
    },
  };
}

const NO_STORE = { "cache-control": "no-store", "x-content-type-options": "nosniff" };

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...NO_STORE });
  res.end(JSON.stringify(body));
}

function parseJson(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    throw new HttpError(400, "The request is not valid JSON.");
  }
}

async function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  if (Number(req.headers["content-length"] ?? 0) > limit) throw new HttpError(413, "The request is too large.");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, "The request is too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
