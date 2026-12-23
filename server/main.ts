import { createReadStream, existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi, isTrusted } from "./api.ts";
import { findFfmpeg } from "./ffmpeg.ts";

const DIST = resolve(fileURLToPath(new URL("../dist", import.meta.url)));
const PORT = Number(process.env.PORT ?? 4173);
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const HEADERS = {
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; " +
    "img-src 'self' blob: data:; media-src blob:; connect-src 'self'; base-uri 'none'; " +
    "form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "no-cache",
};

if (!existsSync(join(DIST, "index.html"))) {
  console.error("The editor has not been built yet. Run `npm run build` first.");
  process.exit(1);
}

const api = createApi();

const server = createServer((req, res) => {
  void (async (): Promise<void> => {
    if (await api.handle(req, res)) return;
    const fail = (status: number): void => void res.writeHead(status, HEADERS).end();
    if (!isTrusted(req)) return fail(403);
    if (req.method !== "GET") return fail(405);
    let path: string;
    try {
      path = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
    } catch {
      return fail(400);
    }
    const file = resolve(DIST, `.${path === "/" ? "/index.html" : path}`);
    if (!file.startsWith(DIST + sep) || path.includes("\0")) return fail(404);
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return fail(404);
    const type = TYPES[extname(file)] ?? "application/octet-stream";
    res.writeHead(200, { ...HEADERS, "content-type": type, "content-length": info.size });
    createReadStream(file).on("error", () => res.destroy()).pipe(res);
  })().catch(() => res.destroy());
});

server.on("error", (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === "EADDRINUSE"
      ? `Port ${PORT} is in use. Choose another one, for example PORT=${PORT + 1} npm start.`
      : error.message,
  );
  process.exit(1);
});

// Only this computer can connect.
server.listen(PORT, "127.0.0.1", () => {
  console.log(`Release Reel is running at http://127.0.0.1:${PORT}`);
  console.log("Press Ctrl+C to stop it.");
  void findFfmpeg().then((tools) => {
    if (!tools) console.warn("FFmpeg was not found. You can edit and preview, but not export.");
  });
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    server.closeAllConnections();
    void api.close().finally(() => process.exit(0));
  });
}
