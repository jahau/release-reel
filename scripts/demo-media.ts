/**
 * Creates the pictures and videos in docs/media by using the built editor in a real browser:
 * screenshots, a short recording of making a reel, and the exported demo. Run `npm run build`
 * first. It takes a few minutes.
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Locator, Page } from "@playwright/test";
import { launch } from "./browser.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = (name: string) => join(root, "docs/media", name);
const shots = ["trail-list", "trail-detail", "new-report"].map((n) => join(root, `examples/fernway/${n}.png`));
const work = mkdtempSync(join(tmpdir(), "reel-media-"));
const url = "http://127.0.0.1:4178";
const server = spawn(process.execPath, [join(root, "server/main.ts")], {
  env: { ...process.env, PORT: "4178" },
  stdio: "ignore",
});
process.once("exit", () => server.kill());
const browser = await launch();
const ffmpeg = (...args: string[]) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);

async function open(page: Page) {
  for (let i = 0; ; i++) {
    try {
      await page.goto(url);
      return;
    } catch (error) {
      if (i > 20) throw error;
      await page.waitForTimeout(250);
    }
  }
}

async function exportReel(page: Page, format: string, quality: string, path: string) {
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByLabel("File type").selectOption(format);
  await page.getByLabel("Quality").selectOption(quality);
  await page.getByRole("button", { name: "Start export" }).click();
  const button = page.getByRole("button", { name: "Download" });
  const failure = page.getByRole("alert");
  await button.or(failure).waitFor({ timeout: 300_000 });
  if (await failure.isVisible()) throw new Error(await failure.innerText());
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  await download.saveAs(path);
}

async function pictures() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
  await open(page);
  await page.getByRole("button", { name: "Open demo" }).click();
  await page.locator(".clip").nth(1).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: out("editor.png") });
  await page.locator(".clip").nth(4).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: out("feature-cards.png") });
  await exportReel(page, "mp4", "medium", out("fernway.mp4"));
  await page.locator("video").evaluate((v: HTMLVideoElement) => (v.currentTime = 6));
  await page.waitForTimeout(700);
  await page.screenshot({ path: out("export.png") });
  await page.getByRole("button", { name: "Close" }).click();
  await exportReel(page, "gif", "readme", out("fernway.gif"));
}

/** Take a picture of the page several times a second while the steps run. */
async function recording() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await open(page);
  await page.evaluate(() => {
    const dot = document.createElement("div");
    dot.id = "pointer";
    Object.assign(dot.style, {
      position: "fixed",
      zIndex: "9",
      left: "640px",
      top: "400px",
      width: "22px",
      height: "22px",
      margin: "-11px",
      borderRadius: "50%",
      background: "#ffb454aa",
      border: "2px solid #fff",
      pointerEvents: "none",
      transition: "left .4s, top .4s",
    });
    document.body.append(dot);
  });
  const fps = 8;
  let frame = 0;
  let running = true;
  const camera = (async () => {
    const begin = Date.now();
    while (running) {
      const image = await page.screenshot({ type: "jpeg", quality: 92 });
      const due = Math.floor(((Date.now() - begin) / 1000) * fps);
      while (frame <= due) writeFileSync(join(work, `${String(frame++).padStart(5, "0")}.jpg`), image);
      await page.waitForTimeout(40);
    }
  })();
  camera.catch(() => undefined); // when a step fails, report the step and not the closed page
  const press = async (target: Locator) => {
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    if (box) {
      await page.evaluate(
        ([x, y]) => {
          const dot = document.getElementById("pointer");
          if (dot) Object.assign(dot.style, { left: `${x}px`, top: `${y}px` });
        },
        [box.x + box.width / 2, box.y + box.height / 2],
      );
    }
    await page.waitForTimeout(600);
    await target.click();
    await page.waitForTimeout(700);
  };
  const type = async (label: string, text: string) => {
    await press(page.getByRole("textbox", { name: label, exact: true }));
    await page.getByRole("textbox", { name: label, exact: true }).fill("");
    await page.getByRole("textbox", { name: label, exact: true }).pressSequentially(text, { delay: 35 });
  };
  await press(page.getByRole("button", { name: /Quick teaser/ }));
  await type("Headline", "Fernway 1.0");
  await page.getByTestId("image-input").setInputFiles(shots);
  await page.waitForTimeout(1500);
  await press(page.locator(".clip").nth(1));
  await type("Caption", "See which trails are open");
  await press(page.getByRole("button", { name: "Harbour" }));
  await press(page.getByRole("button", { name: "Feature cards" }));
  await press(page.locator(".clip").first());
  await press(page.getByRole("button", { name: "Play" }));
  await page.waitForTimeout(6000);
  await press(page.getByRole("button", { name: "Export", exact: true }));
  await page.waitForTimeout(1200);
  running = false;
  await camera;
  ffmpeg("-framerate", String(fps), "-i", join(work, "%05d.jpg"), "-vf", "format=yuv420p", "-c:v", "libx264", "-crf", "24", "-movflags", "+faststart", out("walkthrough.mp4"));
}

try {
  await Promise.all([pictures(), recording()]);
} finally {
  await browser.close();
  server.kill();
  rmSync(work, { recursive: true, force: true });
}
