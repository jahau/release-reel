import type { Project, Scene } from "./model.ts";

export interface Moment {
  index: number;
  scene: Scene;
  /** Seconds since the scene started. */
  local: number;
  /** Set while the scene is still replacing the previous one; progress runs from 0 to 1. */
  incoming: { previous: Scene; progress: number } | null;
}

export function totalDuration(project: Pick<Project, "scenes">): number {
  return round(project.scenes.reduce((sum, s) => sum + s.duration, 0));
}

export function sceneStart(project: Pick<Project, "scenes">, index: number): number {
  return round(project.scenes.slice(0, index).reduce((sum, s) => sum + s.duration, 0));
}

/** A transition plays at the start of its scene and takes at most half of it. */
export function transitionLength(scene: Scene, index: number): number {
  if (index === 0 || scene.transition.type === "cut") return 0;
  return Math.min(scene.transition.duration, scene.duration / 2);
}

export function momentAt(project: Pick<Project, "scenes">, time: number): Moment {
  const { scenes } = project;
  let start = 0;
  let index = 0;
  for (; index < scenes.length - 1; index++) {
    const end = start + (scenes[index]?.duration ?? 0);
    if (time < end - 1e-6) break;
    start = end;
  }
  const scene = scenes[index];
  if (!scene) throw new Error("a project needs at least one scene");
  const local = Math.min(Math.max(time - start, 0), scene.duration);
  const length = transitionLength(scene, index);
  const previous = scenes[index - 1];
  return {
    index,
    scene,
    local,
    incoming: previous && local < length ? { previous, progress: local / length } : null,
  };
}

export function frameCount(project: Pick<Project, "scenes">, fps: number): number {
  return Math.max(1, Math.round(totalDuration(project) * fps));
}

const round = (seconds: number) => Math.round(seconds * 1000) / 1000;
