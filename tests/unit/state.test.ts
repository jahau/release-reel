import { describe, expect, it } from "vitest";
import { LIMITS } from "../../src/core/limits.ts";
import type { Asset, Project } from "../../src/core/model.ts";
import { TEMPLATES, createProject, createScene } from "../../src/core/templates.ts";
import {
  applyTemplate,
  assignAsset,
  initialState,
  insertAfter,
  moveScene,
  placeAssets,
  reducer,
  removeScene,
  updateScene,
} from "../../src/ui/state.ts";

const asset = (id: string): Asset => ({ id, name: `${id}.png`, type: "image/png", width: 1, height: 1, data: "" });
const images = (p: Project) => p.scenes.flatMap((s) => (s.type === "screenshot" ? [s.assetId] : []));

describe("project changes", () => {
  it("fills empty screenshot scenes, then adds scenes", () => {
    const project = createProject("quick-teaser"); // one screenshot scene
    const next = placeAssets(project, [asset("a"), asset("b"), asset("c")]);
    expect(images(next)).toEqual(["a", "b", "c"]);
    expect(next.scenes.at(-1)?.type).toBe("outro");
  });

  it("drops images that no scene uses", () => {
    let project = placeAssets(createProject("quick-teaser"), [asset("a")]);
    const id = project.scenes[1]?.id ?? "";
    project = assignAsset(project, id, asset("b"));
    expect(project.assets.map((a) => a.id)).toEqual(["b"]);
    expect(removeScene(project, id).assets).toEqual([]);
  });

  it("keeps screenshots when a template is applied", () => {
    const project = placeAssets(createProject("project-launch"), [asset("a"), asset("b"), asset("c")]);
    const teaser = TEMPLATES.find((t) => t.id === "quick-teaser");
    expect(images(applyTemplate(project, teaser?.scenes() ?? []))).toEqual(["a", "b", "c"]);
  });

  it("moves and removes scenes within bounds", () => {
    const project = createProject("quick-teaser");
    const [first, second] = project.scenes.map((s) => s.id);
    expect(moveScene(project, first ?? "", -1)).toBe(project);
    expect(moveScene(project, first ?? "", 1).scenes[0]?.id).toBe(second);
    const single = { ...project, scenes: project.scenes.slice(0, 1) };
    expect(removeScene(single, first ?? "")).toBe(single);
  });

  it("keeps the reel within the time limit", () => {
    const scenes = Array.from({ length: LIMITS.totalSeconds / 20 }, () => createScene("title", { duration: 20 }));
    const full = { ...createProject(), scenes };
    expect(insertAfter(full, scenes[0]?.id ?? "", createScene("title"))).toBe(full);
    const last = scenes.at(-1)?.id ?? "";
    const shorter = updateScene(full, last, { duration: 10 });
    const extra = insertAfter(shorter, last, createScene("title", { duration: 10 }));
    expect(extra.scenes).toHaveLength(scenes.length + 1);
    expect(updateScene(extra, last, { duration: 10.5 })).toBe(extra);
  });
});

describe("history", () => {
  const rename = (name: string, key?: string) =>
    ({ type: "edit", change: (p: Project) => ({ ...p, name }), ...(key ? { key } : {}) }) as const;

  it("undoes typing in one field as one step", () => {
    let state = initialState(createProject());
    for (const name of ["a", "ab", "abc"]) state = reducer(state, rename(name, "name"));
    state = reducer(state, rename("x"));
    state = reducer(state, { type: "undo" });
    expect(state.project.name).toBe("abc");
    state = reducer(state, { type: "undo" });
    expect(state.project.name).toBe("Untitled reel");
    expect(state.project).toBe(state.saved);
    state = reducer(state, { type: "redo" });
    expect(state.project.name).toBe("abc");
  });

  it("selects an existing scene after undo", () => {
    let state = initialState(createProject());
    const scene = createScene("title");
    const change = (p: Project) => insertAfter(p, p.scenes[0]?.id ?? "", scene);
    state = reducer(state, { type: "edit", change, select: scene.id });
    expect(state.selectedId).toBe(scene.id);
    state = reducer(state, { type: "undo" });
    expect(state.project.scenes.some((s) => s.id === state.selectedId)).toBe(true);
  });
});
