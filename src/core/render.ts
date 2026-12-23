import { type Brand, type Project, type Scene, type SceneOf } from "./model.ts";
import { momentAt } from "./timeline.ts";

/**
 * Draws one moment of a project. The preview and the export both use renderFrame, and it
 * depends only on its arguments, so an exported frame matches the preview.
 */
export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Picture = CanvasImageSource & { width: number; height: number };

export interface RenderTarget {
  ctx: Ctx;
  width: number;
  height: number;
  /** A second canvas of the same size, used to blend two scenes. */
  layer: () => Ctx & { canvas: CanvasImageSource };
}

export const FONT = '"Inter Variable", "Segoe UI", "Helvetica Neue", Arial, sans-serif';

interface View {
  ctx: Ctx;
  w: number;
  h: number;
  /** Size unit: 1/1080 of the shorter side. */
  u: number;
  pad: number;
  brand: Brand;
  pictures: ReadonlyMap<string, Picture>;
  /** Head start for the entrance animations, in seconds. */
  lead: number;
}

/** The first scene starts partly drawn, so that the first frame works as a thumbnail. */
const FIRST_SCENE_LEAD = 0.5;

export function renderFrame(
  target: RenderTarget,
  project: Project,
  pictures: ReadonlyMap<string, Picture>,
  time: number,
): void {
  const { ctx, width: w, height: h } = target;
  const u = Math.min(w, h) / 1080;
  const { index, scene, local, incoming } = momentAt(project, time);
  const lead = index === 0 ? FIRST_SCENE_LEAD : 0;
  const view: View = { ctx, w, h, u, pad: 96 * u, brand: project.brand, pictures, lead };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  if (!incoming) {
    drawScene(view, scene, local);
    return;
  }
  const p = easeInOut(incoming.progress);
  const previous = () => drawScene(view, incoming.previous, incoming.previous.duration);
  switch (scene.transition.type) {
    case "slide":
      shifted(view, -p * w, previous);
      shifted(view, (1 - p) * w, () => drawScene(view, scene, local));
      return;
    case "wipe":
      previous();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w * p, h);
      ctx.clip();
      drawScene(view, scene, local);
      ctx.restore();
      ctx.fillStyle = project.brand.accent;
      ctx.fillRect(w * p - 6 * u, 0, 6 * u, h);
      return;
    default: {
      previous();
      const layer = target.layer();
      drawScene({ ...view, ctx: layer }, scene, local);
      const zoom = scene.transition.type === "zoom" ? 0.86 + 0.14 * p : 1;
      ctx.save();
      ctx.globalAlpha = p;
      ctx.drawImage(layer.canvas, (w * (1 - zoom)) / 2, (h * (1 - zoom)) / 2, w * zoom, h * zoom);
      ctx.restore();
    }
  }
}

function shifted(view: View, x: number, draw: () => void): void {
  view.ctx.save();
  view.ctx.translate(x, 0);
  draw();
  view.ctx.restore();
}

function drawScene(view: View, scene: Scene, t: number): void {
  const { ctx, w, h, brand } = view;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.fillStyle = brand.background;
  ctx.fillRect(0, 0, w, h);
  switch (scene.type) {
    case "title":
      drawTitle(view, scene, t);
      break;
    case "screenshot":
      drawScreenshot(view, scene, t);
      break;
    case "features":
      drawFeatures(view, scene, t);
      break;
    case "outro":
      drawOutro(view, scene, t);
      break;
  }
  ctx.restore();
}

// ------------------------------------------------------------------ scenes

function drawTitle(view: View, scene: SceneOf<"title">, t: number): void {
  const { ctx, w, h, u, pad, brand } = view;
  const width = w - pad * 2;
  const eyebrow = fit(ctx, scene.eyebrow, width, 60 * u, 40 * u, 650);
  const heading = fit(ctx, scene.heading, width, h * 0.45, 140 * u, 750, 1.06);
  const text = fit(ctx, scene.text, Math.min(width, 1300 * u), h * 0.25, 50 * u, 420, 1.35);
  const gap = 36 * u;
  const blocks = [eyebrow, heading, text].filter((b) => b.lines.length);
  const total = blocks.reduce((s, b) => s + b.height, 0) + gap * Math.max(0, blocks.length - 1);
  let y = (h - total) / 2;
  for (const [i, block] of blocks.entries()) {
    const color = block === eyebrow ? brand.accent : brand.text;
    entering(view, t, 0.1 + i * 0.15, () => write(ctx, block, pad, y, color));
    y += block.height + gap;
  }
  ctx.fillStyle = brand.accent;
  ctx.fillRect(0, h - 14 * u, w * easeOut(clamp(t / Math.max(scene.duration, 0.1))), 14 * u);
}

function drawScreenshot(view: View, scene: SceneOf<"screenshot">, t: number): void {
  const { ctx, w, h, u, pad, brand, pictures } = view;
  const caption = fit(ctx, scene.caption, w - pad * 2, h * 0.2, 54 * u, 600, 1.25);
  const captionSpace = caption.lines.length ? caption.height + 48 * u : 0;
  const top = scene.captionPosition === "top";
  const margin = 72 * u;
  const area = {
    x: margin,
    y: margin + (top ? captionSpace : 0),
    w: w - margin * 2,
    h: h - margin * 2 - captionSpace,
  };
  const bar = scene.frame === "window" ? 44 * u : 0;
  const picture = scene.assetId ? pictures.get(scene.assetId) : undefined;
  const ratio = picture ? picture.width / picture.height : 16 / 10;
  const iw = Math.min(area.w, (area.h - bar) * ratio);
  const ih = iw / ratio;
  const x = area.x + (area.w - iw) / 2;
  const y = area.y + (area.h - ih - bar) / 2;

  entering(view, t, 0, () => {
    // Move the whole window instead of cropping the image, so that nothing gets cut off.
    const m = motion(scene.motion, clamp(t / scene.duration));
    const [cx, cy] = [area.x + area.w / 2, area.y + area.h / 2];
    ctx.translate(cx + m.x * w, cy);
    ctx.scale(m.scale, m.scale);
    ctx.translate(-cx, -cy);
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 60 * u;
    ctx.shadowOffsetY = 20 * u;
    ctx.fillStyle = brand.surface;
    rounded(ctx, x, y, iw, ih + bar, 18 * u);
    ctx.fill();
    ctx.restore();
    ctx.save();
    rounded(ctx, x, y, iw, ih + bar, 18 * u);
    ctx.clip();
    if (bar) {
      ctx.fillStyle = brand.text;
      ctx.globalAlpha *= 0.3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x + (28 + i * 26) * u, y + bar / 2, 7 * u, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha /= 0.3;
    }
    ctx.beginPath();
    ctx.rect(x, y + bar, iw, ih);
    ctx.clip();
    if (picture) {
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(picture, x, y + bar, iw, ih);
    } else {
      const note = fit(ctx, "Choose a screenshot for this scene", iw * 0.8, ih, 40 * u, 500);
      ctx.globalAlpha *= 0.7;
      write(ctx, note, x + iw / 2, y + bar + (ih - note.height) / 2, brand.text, "center");
    }
    ctx.restore();
  });
  const cy = top ? margin : h - margin - caption.height;
  entering(view, t, 0.25, () => write(ctx, caption, w / 2, cy, brand.text, "center"));
}

function motion(kind: SceneOf<"screenshot">["motion"], p: number): { scale: number; x: number } {
  switch (kind) {
    case "zoom-in":
      return { scale: 0.93 + 0.07 * p, x: 0 };
    case "zoom-out":
      return { scale: 1 - 0.07 * p, x: 0 };
    case "pan":
      return { scale: 0.96, x: 0.015 - 0.03 * p };
    case "none":
      return { scale: 1, x: 0 };
  }
}

type Card = SceneOf<"features">["cards"][number];

export function cardColumns(count: number, w: number, h: number): number {
  if (h > w) return 1;
  if (w === h) return count <= 3 ? 1 : 2;
  if (count === 4) return 2;
  return Math.min(count, 3);
}

function drawFeatures(view: View, scene: SceneOf<"features">, t: number): void {
  const { ctx, w, h, u, pad, brand } = view;
  const heading = fit(ctx, scene.heading, w - pad * 2, h * 0.2, 84 * u, 720, 1.1);
  const columns = cardColumns(scene.cards.length, w, h);
  const rows = Math.ceil(scene.cards.length / columns);
  const gap = 32 * u;
  const headingSpace = heading.lines.length ? heading.height + 56 * u : 0;
  const cw = (w - pad * 2 - gap * (columns - 1)) / columns;
  const room = h - pad * 2 - headingSpace;
  const most = (room - gap * (rows - 1)) / rows;
  const inset = 40 * u;
  const inner = cw - inset * 2;
  // One size for all cards, so that a long text does not make its card look less important.
  const title = (c: Card, size: number) => fit(ctx, c.title, inner, most * 0.35, size, 680, 1.15);
  const text = (c: Card, size: number) => fit(ctx, c.text, inner, most * 0.45, size, 420, 1.35);
  const titleSize = Math.min(...scene.cards.map((c) => title(c, 50 * u).size));
  const textSize = Math.min(...scene.cards.map((c) => text(c, 40 * u).size));
  const cards = scene.cards.map((c) => ({ title: title(c, titleSize), text: text(c, textSize) }));
  const chrome = inset * 2 + 44 * u;
  const ch = Math.min(most, chrome + Math.max(...cards.map((c) => c.title.height + c.text.height)));
  const y0 = pad + (room - (ch * rows + gap * (rows - 1))) / 2;
  entering(view, t, 0.05, () => write(ctx, heading, pad, y0, brand.text));
  cards.forEach((card, i) => {
    const x = pad + (i % columns) * (cw + gap);
    const y = y0 + headingSpace + Math.floor(i / columns) * (ch + gap);
    entering(view, t, 0.25 + i * 0.18, () => {
      ctx.fillStyle = brand.surface;
      rounded(ctx, x, y, cw, ch, 20 * u);
      ctx.fill();
      ctx.fillStyle = brand.accent;
      ctx.fillRect(x + inset, y + inset, 48 * u, 6 * u);
      write(ctx, card.title, x + inset, y + inset + 28 * u, brand.text);
      ctx.globalAlpha *= 0.85;
      write(ctx, card.text, x + inset, y + inset + 44 * u + card.title.height, brand.text);
    });
  });
}

function drawOutro(view: View, scene: SceneOf<"outro">, t: number): void {
  const { ctx, w, h, u, pad, brand } = view;
  const width = w - pad * 2;
  const heading = fit(ctx, scene.heading, width, h * 0.35, 120 * u, 750, 1.08);
  const command = fit(ctx, scene.command, width - 80 * u, 130 * u, 46 * u, 560);
  const link = fit(ctx, scene.link, width, 130 * u, 46 * u, 600);
  const boxed = command.height + 52 * u;
  const gap = 48 * u;
  const heights = [heading.height, command.lines.length ? boxed : 0, link.height].filter(Boolean);
  let y = (h - heights.reduce((s, v) => s + v, 0) - gap * Math.max(0, heights.length - 1)) / 2;
  if (heading.lines.length) {
    const at = y;
    entering(view, t, 0.1, () => write(ctx, heading, w / 2, at, brand.text, "center"));
    y += heading.height + gap;
  }
  if (command.lines.length) {
    const at = y;
    entering(view, t, 0.3, () => {
      const bw = command.width + 80 * u;
      ctx.fillStyle = brand.surface;
      rounded(ctx, (w - bw) / 2, at, bw, boxed, 16 * u);
      ctx.fill();
      write(ctx, command, w / 2, at + 26 * u, brand.text, "center");
    });
    y += boxed + gap;
  }
  const at = y;
  entering(view, t, 0.45, () => write(ctx, link, w / 2, at, brand.accent, "center"));
}

// ------------------------------------------------------------------ drawing helpers

/** Fade and lift an element into place, starting `delay` seconds into the scene. */
function entering(view: View, t: number, delay: number, draw: () => void): void {
  const p = easeOut(clamp((t + view.lead - delay) / 0.6));
  if (p <= 0) return;
  view.ctx.save();
  view.ctx.globalAlpha *= p;
  view.ctx.translate(0, (1 - p) * 40 * view.u);
  draw();
  view.ctx.restore();
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

export interface TextBlock {
  lines: string[];
  size: number;
  weight: number;
  lineHeight: number;
  width: number;
  height: number;
}

const setFont = (ctx: Ctx, size: number, weight: number) => {
  ctx.font = `${weight} ${size}px ${FONT}`;
};

/** Wrap text into a box, reducing the size until it fits. */
export function fit(
  ctx: Ctx,
  text: string,
  maxWidth: number,
  maxHeight: number,
  size: number,
  weight: number,
  leading = 1.2,
): TextBlock {
  const clean = text.trim();
  let current = size;
  for (;;) {
    setFont(ctx, current, weight);
    const lines = clean ? wrap(clean, maxWidth, (s) => ctx.measureText(s).width) : [];
    const height = lines.length * current * leading;
    if (height <= maxHeight || current <= size * 0.3) {
      const width = Math.max(0, ...lines.map((l) => ctx.measureText(l).width));
      return { lines, size: current, weight, lineHeight: current * leading, width, height };
    }
    current *= 0.92;
  }
}

function write(
  ctx: Ctx,
  block: TextBlock,
  x: number,
  y: number,
  color: string,
  align: "left" | "center" = "left",
): void {
  setFont(ctx, block.size, block.weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  block.lines.forEach((line, i) => ctx.fillText(line, x, y + block.lineHeight * (i + 0.5)));
}

/** Break text into lines at spaces and line breaks; words that are too long are split. */
export function wrap(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const { segment } of new Intl.Segmenter().segment(word)) {
        if (line && measure(line + segment) > maxWidth) {
          lines.push(line);
          line = "";
        }
        line += segment;
      }
    }
    lines.push(line);
  }
  return lines;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (p: number) => 1 - (1 - p) ** 3;
const easeInOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
