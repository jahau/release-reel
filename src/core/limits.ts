/** Limits shared by the editor and the export server. */
export const LIMITS = {
  /** One imported screenshot. */
  imageBytes: 15 * 1024 * 1024,
  imageSide: 8192,
  imagePixels: 40_000_000,
  assets: 30,
  /** A project file, including its embedded screenshots. */
  projectBytes: 150 * 1024 * 1024,
  scenes: 40,
  sceneSeconds: { min: 1, max: 20 },
  transitionSeconds: { min: 0.1, max: 2 },
  totalSeconds: 180,
  gifSeconds: 30,
  shortText: 120,
  longText: 400,
  cards: 6,
  /** Export frames sent to the local server. */
  frameSide: 1920,
  gifFrameSide: 960,
  fps: { min: 5, max: 60 },
} as const;
