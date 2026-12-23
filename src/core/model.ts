import * as z from "zod/mini";
import { LIMITS } from "./limits.ts";

/**
 * Project file format, version 1.
 *
 * Saved projects have to keep opening. When the format changes, raise FORMAT_VERSION, add a
 * migration in project-file.ts and keep the old fixture in tests/fixtures.
 */
export const FORMAT = "release-reel-project";
export const FORMAT_VERSION = 1;

const id = z.string().check(z.regex(/^[a-z0-9-]{1,40}$/));
const short = z.string().check(z.maxLength(LIMITS.shortText));
const long = z.string().check(z.maxLength(LIMITS.longText));
const color = z.string().check(z.regex(/^#[0-9a-f]{6}$/i));

const transition = z.strictObject({
  type: z.enum(["cut", "fade", "slide", "wipe", "zoom"]),
  duration: z
    .number()
    .check(z.gte(LIMITS.transitionSeconds.min), z.lte(LIMITS.transitionSeconds.max)),
});

const common = {
  id,
  duration: z.number().check(z.gte(LIMITS.sceneSeconds.min), z.lte(LIMITS.sceneSeconds.max)),
  transition,
};

const titleScene = z.strictObject({
  ...common,
  type: z.literal("title"),
  eyebrow: short,
  heading: short,
  text: long,
});

const screenshotScene = z.strictObject({
  ...common,
  type: z.literal("screenshot"),
  assetId: z.nullable(id),
  caption: long,
  captionPosition: z.enum(["top", "bottom"]),
  frame: z.enum(["window", "plain"]),
  motion: z.enum(["none", "zoom-in", "zoom-out", "pan"]),
});

const featuresScene = z.strictObject({
  ...common,
  type: z.literal("features"),
  heading: short,
  cards: z
    .array(z.strictObject({ id, title: short, text: long }))
    .check(z.minLength(1), z.maxLength(LIMITS.cards)),
});

const outroScene = z.strictObject({
  ...common,
  type: z.literal("outro"),
  heading: short,
  command: short,
  link: short,
});

const scene = z.discriminatedUnion("type", [
  titleScene,
  screenshotScene,
  featuresScene,
  outroScene,
]);

const asset = z.strictObject({
  id,
  name: z.string().check(z.maxLength(200)),
  type: z.enum(["image/png", "image/jpeg", "image/webp"]),
  width: z.number().check(z.int(), z.gte(1), z.lte(LIMITS.imageSide)),
  height: z.number().check(z.int(), z.gte(1), z.lte(LIMITS.imageSide)),
  /** Base64 without a data URL prefix. */
  data: z.string().check(z.maxLength(Math.ceil(LIMITS.imageBytes / 3) * 4)),
});

const brand = z.strictObject({
  background: color,
  surface: color,
  text: color,
  accent: color,
});

export const projectSchema = z.strictObject({
  format: z.literal(FORMAT),
  version: z.literal(FORMAT_VERSION),
  name: short,
  aspect: z.enum(["16:9", "1:1", "9:16"]),
  brand,
  assets: z.array(asset).check(z.maxLength(LIMITS.assets)),
  scenes: z.array(scene).check(z.minLength(1), z.maxLength(LIMITS.scenes)),
});

export type Project = z.infer<typeof projectSchema>;
export type Scene = Project["scenes"][number];
export type SceneType = Scene["type"];
export type SceneOf<T extends SceneType> = Extract<Scene, { type: T }>;
export type Asset = Project["assets"][number];
export type Brand = Project["brand"];
export type Aspect = Project["aspect"];
export type Transition = Scene["transition"];

export const DIMENSIONS: Record<Aspect, { width: number; height: number }> = {
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
};

export const SCENE_LABELS: Record<SceneType, string> = {
  title: "Title",
  screenshot: "Screenshot",
  features: "Feature cards",
  outro: "Closing",
};

export function newId(): string {
  return crypto.randomUUID();
}
