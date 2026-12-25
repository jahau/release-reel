import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = ["trail-list", "trail-detail", "new-report"].map((n) => `examples/fernway/${n}.png`);

test.beforeEach(async ({ page, baseURL }) => {
  // The acceptance criterion: no external service. Any other request fails the test.
  const problems: string[] = [];
  page.on("request", (r) => {
    if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(`${baseURL}/`)) problems.push(r.url());
  });
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(m.text());
  });
  (page as Page & { problems?: string[] }).problems = problems;
  await page.goto("/");
});

test.afterEach(({ page }) => {
  expect((page as Page & { problems?: string[] }).problems).toEqual([]);
});

const pixels = (page: Page) =>
  page.locator(".canvas-box canvas").evaluate((c: HTMLCanvasElement) => c.toDataURL());

async function exportAs(page: Page, format: "mp4" | "gif", quality: string, path: string) {
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByLabel("File type").selectOption(format);
  await page.getByLabel("Quality").selectOption(quality);
  await page.getByRole("button", { name: "Start export" }).click();
  await expect(page.getByRole("button", { name: "Download" })).toBeVisible({ timeout: 90_000 });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download" }).click(),
  ]);
  await download.saveAs(path);
  await page.getByRole("button", { name: "Close" }).click();
  return download.suggestedFilename();
}

const probe = (path: string) =>
  execFileSync("ffprobe", [
    ...["-v", "error", "-show_entries", "stream=codec_name,width,height:format=duration", "-of", "csv=p=0", path],
  ])
    .toString()
    .trim()
    .split(/[\n,]/)
    .filter(Boolean); // some versions of ffprobe add empty fields

test("import three screenshots and export a video", async ({ page }, info) => {
  await page.getByRole("button", { name: /Quick teaser/ }).click();
  await page.getByTestId("image-input").setInputFiles(SHOTS);
  await expect(page.getByText("Imported 3 screenshots.")).toBeVisible();
  await expect(page.locator(".clip.screenshot")).toHaveCount(3);
  await page.getByLabel("Project name").fill("My first reel");

  const video = info.outputPath("reel.mp4");
  expect(await exportAs(page, "mp4", "draft", video)).toBe("my-first-reel.mp4");
  const [codec, width, height, duration] = probe(video);
  expect([codec, width, height]).toEqual(["h264", "960", "540"]);
  expect(Number(duration)).toBeCloseTo(16, 0);

  // It is animated: frames differ within a scene and between scenes.
  const frames = execFileSync("ffmpeg", ["-v", "error", "-i", video, "-vf", "fps=2", "-f", "framemd5", "-"]);
  const hashes = frames.toString().split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split(",").at(-1));
  expect(new Set(hashes).size).toBeGreaterThan(20);
});

test("export a tall GIF", async ({ page }, info) => {
  await page.getByRole("button", { name: /Quick teaser/ }).click();
  await page.getByTestId("image-input").setInputFiles(SHOTS.slice(0, 1));
  await page.getByLabel("Shape").selectOption("9:16");
  const gif = info.outputPath("reel.gif");
  await exportAs(page, "gif", "small", gif);
  expect(probe(gif).slice(0, 3)).toEqual(["gif", "270", "480"]);
  expect(statSync(gif).size).toBeGreaterThan(10_000);
});

test("cancel an export", async ({ page }) => {
  await page.getByRole("button", { name: "Open demo" }).click();
  await expect(page.getByLabel("Project name")).toHaveValue("Fernway 1.0");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByRole("button", { name: "Start export" }).click();
  await expect(page.getByText(/% of frames drawn/)).toBeVisible();
  const ended = page.waitForResponse((r) => r.request().method() === "DELETE");
  await page.getByRole("button", { name: "Cancel export" }).click();
  await expect(page.getByRole("button", { name: "Start export" })).toBeEnabled();
  expect((await ended).status()).toBe(200); // the server ends the export too
});

test("closing the tab ends the export", async ({ page, context }) => {
  const id = page.waitForResponse((r) => r.url().endsWith("/api/exports"));
  await page.getByRole("button", { name: "Open demo" }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByRole("button", { name: "Start export" }).click();
  const { id: session } = (await (await id).json()) as { id: string };
  await expect(page.getByText(/% of frames drawn/)).toBeVisible();
  const other = await context.newPage();
  await other.goto("/");
  await page.close();
  const status = () =>
    other.evaluate(
      async (path) =>
        (await fetch(path, { method: "POST", headers: { "x-release-reel": "1" } })).status,
      `/api/exports/${session}/finish`,
    );
  await other.waitForTimeout(1000);
  expect(await status()).toBe(404);
});

test("save, change and restore a project", async ({ page }, info) => {
  await page.getByRole("button", { name: "Open demo" }).click();
  await page.locator(".clip").nth(1).click();
  await page.waitForTimeout(300);
  const original = await pixels(page);
  const file = info.outputPath("demo.reel.json");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Save project" }).click(),
  ]);
  await download.saveAs(file);

  await page.getByRole("button", { name: "Paper" }).click();
  await expect.poll(() => pixels(page)).not.toBe(original);
  page.once("dialog", (d) => void d.accept());
  await page.getByTestId("project-input").setInputFiles(file);
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await page.locator(".clip").nth(1).click();
  await expect.poll(() => pixels(page)).toBe(original);
});

test("play the preview", async ({ page }) => {
  await page.getByRole("button", { name: "Open demo" }).click();
  const start = await pixels(page);
  await page.getByRole("button", { name: "Play" }).click();
  await expect(page.locator(".clip").nth(1)).toHaveAttribute("aria-current", "true", { timeout: 10_000 });
  await page.getByRole("button", { name: "Pause" }).click();
  expect(await pixels(page)).not.toBe(start);
});
