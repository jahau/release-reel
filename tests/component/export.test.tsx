import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QUALITIES } from "../../src/core/export-settings.ts";
import { createProject } from "../../src/core/templates.ts";
import { exportReel } from "../../src/export/run.ts";

vi.mock("../../src/core/render.ts", () => ({ renderFrame: () => undefined }));

const never = new Promise<never>(() => undefined);
const created = () => new Response(JSON.stringify({ id: "1" }), { status: 201 });
let requests: string[];
let answer: Record<string, () => Promise<Response>>;
let deliverFrame: boolean;

beforeEach(() => {
  requests = [];
  answer = {};
  deliverFrame = true;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => {
    if (deliverFrame) done(new Blob(["frame"]));
  });
  vi.stubGlobal("fetch", (path: string, init: RequestInit) => {
    const request = `${init.method} ${path}`;
    requests.push(request);
    init.signal?.throwIfAborted();
    return Promise.race([
      answer[request]?.() ?? Promise.resolve(new Response("{}")),
      new Promise<never>((_, reject) =>
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason as Error)),
      ),
    ]);
  });
  answer["POST /api/exports"] = async () => created();
});
afterEach(() => vi.restoreAllMocks());

function start() {
  const cancel = new AbortController();
  const [quality] = QUALITIES.mp4;
  if (!quality) throw new Error("no quality");
  const result = exportReel(createProject(), new Map(), "mp4", quality, () => undefined, cancel.signal);
  return { cancel, result };
}

it("cancels while the browser is still drawing a frame", async () => {
  deliverFrame = false;
  const { cancel, result } = start();
  await vi.waitFor(() => expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalled());
  cancel.abort();
  await expect(result).rejects.toThrow(/abort/i);
  expect(requests).toEqual(["POST /api/exports", "DELETE /api/exports/1"]);
});

it("cancels while the export is starting, and ends it when the server answers", async () => {
  let respond: (r: Response) => void = () => undefined;
  answer["POST /api/exports"] = () => new Promise((resolve) => (respond = resolve));
  const { cancel, result } = start();
  cancel.abort();
  await expect(result).rejects.toThrow(/abort/i);
  expect(requests).toEqual(["POST /api/exports"]);
  respond(created());
  await vi.waitFor(() => expect(requests).toContain("DELETE /api/exports/1"));
});

it("does not wait for the server to end a cancelled export", async () => {
  answer["POST /api/exports/1/frames"] = () => never;
  answer["DELETE /api/exports/1"] = () => never;
  const { cancel, result } = start();
  await vi.waitFor(() => expect(requests).toContain("POST /api/exports/1/frames"));
  cancel.abort();
  await expect(result).rejects.toThrow(/abort/i);
  expect(requests.at(-1)).toBe("DELETE /api/exports/1");
});
