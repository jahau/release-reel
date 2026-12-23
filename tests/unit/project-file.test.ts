import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIMITS } from "../../src/core/limits.ts";
import type { Project } from "../../src/core/model.ts";
import { parseProject, serializeProject } from "../../src/core/project-file.ts";
import { TEMPLATES, createProject, createScene } from "../../src/core/templates.ts";
import { png } from "../helpers.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

function sample(): Project {
  const project = createProject("quick-teaser");
  const data = png(4, 3).toString("base64");
  project.assets = [{ id: "shot", name: "näyttö.png", type: "image/png", width: 4, height: 3, data }];
  const scene = project.scenes[1];
  if (scene?.type === "screenshot") scene.assetId = "shot";
  return project;
}

const broken = (change: (p: Record<string, never> & Project) => void) => {
  const copy = JSON.parse(serializeProject(sample()));
  change(copy);
  return () => parseProject(JSON.stringify(copy));
};

describe("project files", () => {
  it("round trips", () => {
    const project = sample();
    expect(parseProject(serializeProject(project))).toEqual(project);
  });

  // This file was saved in format 1. Do not regenerate it: it proves old projects still open.
  it("opens the saved version 1 project", () => {
    const project = parseProject(read("../fixtures/project-v1.reel.json"));
    expect(project.name).toBe("Version 1 fixture");
    expect(project.scenes.map((s) => s.type)).toEqual(["title", "screenshot", "features", "outro"]);
    expect(project.assets).toHaveLength(1);
  });

  it("opens the demo", () => {
    const demo = parseProject(read("../../public/demo/fernway.reel.json"));
    expect(demo.assets).toHaveLength(3);
  });

  it("every template is a valid project", () => {
    for (const { id } of TEMPLATES) {
      const project = createProject(id);
      expect(parseProject(serializeProject(project))).toEqual(project);
    }
  });

  it("refuses files that are not projects", () => {
    expect(() => parseProject("{")).toThrow(/not valid JSON/);
    for (const text of ["null", "[]", "3", "{}", '{"format":"other"}']) {
      expect(() => parseProject(text)).toThrow(/not a Release Reel project/);
    }
  });

  it("explains files from a newer version", () => {
    expect(broken((p) => Object.assign(p, { version: 2 }))).toThrow(/newer Release Reel/);
    expect(broken((p) => Object.assign(p, { version: "1" }))).toThrow(/format version/);
  });

  it("refuses unknown fields and values out of range", () => {
    expect(broken((p) => Object.assign(p, { script: "alert(1)" }))).toThrow(/invalid value/);
    expect(broken((p) => (p.brand.accent = "url(http://x)"))).toThrow(/brand\.accent/);
    expect(broken((p) => Object.assign(p.scenes[0] ?? {}, { duration: 1e9 }))).toThrow(/scenes\.0\.duration/);
    expect(broken((p) => (p.scenes = []))).toThrow(/scenes/);
    expect(broken((p) => (p.name = "x".repeat(LIMITS.shortText + 1)))).toThrow(/name/);
  });

  it("refuses inconsistent files", () => {
    expect(broken((p) => (p.assets = []))).toThrow(/not in the file/);
    expect(broken((p) => p.scenes.push(...p.scenes.slice(0, 1)))).toThrow(/duplicate scene/);
    expect(
      broken((p) => (p.scenes = Array.from({ length: 10 }, () => createScene("title", { duration: 20 })))),
    ).toThrow(/longer than 180 seconds/);
  });

  it("checks the embedded images, not only their descriptions", () => {
    const asset = (fields: object) => broken((p) => Object.assign(p.assets[0] ?? {}, fields));
    expect(asset({ data: "%%%" })).toThrow(/damaged/);
    expect(asset({ data: btoa("<svg/>") })).toThrow(/not a readable/);
    expect(asset({ width: 5 })).toThrow(/does not match/);
    expect(asset({ type: "image/svg+xml" })).toThrow(/invalid value/);
  });
});
