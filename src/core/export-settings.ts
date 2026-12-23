import * as z from "zod/mini";
import { LIMITS } from "./limits.ts";
import { DIMENSIONS, type Aspect } from "./model.ts";

const even = z.number().check(
  z.int(),
  z.gte(16),
  z.lte(LIMITS.frameSide),
  z.refine((v) => v % 2 === 0),
);

/** What the browser asks the local export server for. */
export const exportRequest = z
  .strictObject({
    format: z.enum(["mp4", "gif"]),
    width: even,
    height: even,
    fps: z.number().check(z.int(), z.gte(LIMITS.fps.min), z.lte(LIMITS.fps.max)),
    frames: z.number().check(z.int(), z.gte(1)),
  })
  .check(
    z.refine((r) => r.frames <= r.fps * (r.format === "gif" ? LIMITS.gifSeconds : LIMITS.totalSeconds)),
    z.refine((r) => r.format === "mp4" || Math.max(r.width, r.height) <= LIMITS.gifFrameSide),
  );

export type ExportRequest = z.infer<typeof exportRequest>;
export type ExportFormat = ExportRequest["format"];

export const FRAME_TYPE = { mp4: "image/jpeg", gif: "image/png" } as const;

export interface Quality {
  id: string;
  label: string;
  scale: number;
  fps: number;
}

export const QUALITIES: Record<ExportFormat, Quality[]> = {
  mp4: [
    { id: "full", label: "Full size, 30 fps", scale: 1, fps: 30 },
    { id: "medium", label: "Two thirds, 30 fps", scale: 2 / 3, fps: 30 },
    { id: "draft", label: "Half size, 15 fps (fast)", scale: 1 / 2, fps: 15 },
  ],
  gif: [
    { id: "readme", label: "README size, 12 fps", scale: 0.4, fps: 12 },
    { id: "small", label: "Small, 10 fps", scale: 0.25, fps: 10 },
  ],
};

export function outputSize(aspect: Aspect, scale: number): { width: number; height: number } {
  const { width, height } = DIMENSIONS[aspect];
  return { width: Math.round((width * scale) / 2) * 2, height: Math.round((height * scale) / 2) * 2 };
}
