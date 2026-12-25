import { describe, expect, it } from "vitest";
import { exportRequest, outputSize } from "../../src/core/export-settings.ts";
import { cardColumns, wrap } from "../../src/core/render.ts";
import { createScene } from "../../src/core/templates.ts";
import { frameCount, momentAt, sceneStart, totalDuration, transitionLength } from "../../src/core/timeline.ts";

const a = createScene("title", { duration: 2 });
const b = createScene("title", { duration: 3, transition: { type: "fade", duration: 1 } });
const c = createScene("outro", { duration: 1, transition: { type: "slide", duration: 2 } });
const project = { scenes: [a, b, c] };

describe("timeline", () => {
  it("adds up scenes", () => {
    expect(totalDuration(project)).toBe(6);
    expect(sceneStart(project, 2)).toBe(5);
    expect(frameCount(project, 30)).toBe(180);
  });

  it("finds the scene and transition at a time", () => {
    expect(momentAt(project, -1)).toMatchObject({ index: 0, local: 0, incoming: null });
    expect(momentAt(project, 2)).toMatchObject({ index: 1, local: 0, incoming: { previous: a, progress: 0 } });
    expect(momentAt(project, 2.5).incoming?.progress).toBeCloseTo(0.5);
    expect(momentAt(project, 3)).toMatchObject({ index: 1, incoming: null });
    expect(momentAt(project, 99)).toMatchObject({ index: 2, local: 1 });
  });

  it("limits transitions", () => {
    expect(transitionLength(b, 0)).toBe(0); // nothing to come from
    expect(transitionLength(c, 2)).toBe(0.5); // half of a short scene
    expect(transitionLength({ ...b, transition: { type: "cut", duration: 1 } }, 1)).toBe(0);
  });
});

describe("text", () => {
  const measure = (s: string) => [...s].length;
  it("wraps at spaces, keeps line breaks and splits long words", () => {
    expect(wrap("one two three", 7, measure)).toEqual(["one two", "three"]);
    expect(wrap("a\nb", 7, measure)).toEqual(["a", "b"]);
    expect(wrap("see abcdefghij", 4, measure)).toEqual(["see", "abcd", "efgh", "ij"]);
  });
  it("does not split emoji", () => {
    const family = "👨‍👩‍👧";
    expect(wrap(family + family, 5, measure)).toEqual([family, family]);
  });
  it("arranges cards", () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => cardColumns(n, 16, 9))).toEqual([1, 2, 3, 2, 3, 3]);
    expect(cardColumns(4, 1, 1)).toBe(2);
    expect(cardColumns(6, 9, 16)).toBe(1);
  });
});

describe("export settings", () => {
  const ok = { format: "mp4", width: 1920, height: 1080, fps: 30, frames: 30 };
  it("always gives even sizes", () => {
    for (const scale of [1, 2 / 3, 0.5, 0.4, 0.25]) {
      const { width, height } = outputSize("9:16", scale);
      expect([width % 2, height % 2]).toEqual([0, 0]);
    }
  });
  it.each([
    [ok, true],
    [{ ...ok, width: 1921 }, false],
    [{ ...ok, width: 3840 }, false],
    [{ ...ok, frames: 30 * 181 }, false],
    [{ ...ok, format: "gif" }, false], // too large for a GIF
    [{ ...ok, format: "gif", width: 768, height: 432 }, true],
    [{ ...ok, format: "webm" }, false],
    [{ ...ok, output: "/etc/passwd" }, false],
  ])("validates %j", (request, valid) => {
    expect(exportRequest.safeParse(request).success).toBe(valid);
  });
});
