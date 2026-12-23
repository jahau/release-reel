import { LIMITS } from "../core/limits.ts";
import type { Asset, Project, Scene } from "../core/model.ts";
import { createScene } from "../core/templates.ts";
import { totalDuration } from "../core/timeline.ts";

export interface EditorState {
  project: Project;
  selectedId: string;
  past: Project[];
  future: Project[];
  /** The project as last saved or opened. */
  saved: Project;
  /** Consecutive edits of the same field become one undo step. */
  lastEdit: string | null;
}

export type Action =
  | { type: "load"; project: Project; saved: boolean }
  | { type: "select"; id: string }
  | { type: "edit"; key?: string; change: (project: Project) => Project; select?: string }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "saved"; project: Project };

const HISTORY = 100;

export function initialState(project: Project): EditorState {
  return {
    project,
    selectedId: project.scenes[0]?.id ?? "",
    past: [],
    future: [],
    saved: project,
    lastEdit: null,
  };
}

const keepSelection = (project: Project, id: string) =>
  project.scenes.some((s) => s.id === id) ? id : (project.scenes[0]?.id ?? "");

export function reducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case "load":
      return { ...initialState(action.project), saved: action.saved ? action.project : state.saved };
    case "select":
      return { ...state, selectedId: action.id, lastEdit: null };
    case "edit": {
      const project = action.change(state.project);
      if (project === state.project) return state;
      const merge = action.key !== undefined && action.key === state.lastEdit;
      return {
        ...state,
        project,
        selectedId: keepSelection(project, action.select ?? state.selectedId),
        past: merge ? state.past : [...state.past, state.project].slice(-HISTORY),
        future: [],
        lastEdit: action.key ?? null,
      };
    }
    case "undo": {
      const project = state.past.at(-1);
      if (!project) return state;
      return {
        ...state,
        project,
        selectedId: keepSelection(project, state.selectedId),
        past: state.past.slice(0, -1),
        future: [state.project, ...state.future],
        lastEdit: null,
      };
    }
    case "redo": {
      const [project, ...future] = state.future;
      if (!project) return state;
      return {
        ...state,
        project,
        selectedId: keepSelection(project, state.selectedId),
        past: [...state.past, state.project],
        future,
        lastEdit: null,
      };
    }
    case "saved":
      return { ...state, saved: action.project, lastEdit: null };
  }
}

// ------------------------------------------------------------------ project changes

const withScenes = (project: Project, scenes: Scene[]): Project => ({ ...project, scenes });

export function updateScene(project: Project, id: string, fields: Partial<Scene>): Project {
  const scenes = project.scenes.map((s) => (s.id === id ? ({ ...s, ...fields } as Scene) : s));
  const next = withScenes(project, scenes);
  return totalDuration(next) > LIMITS.totalSeconds ? project : next;
}

export function moveScene(project: Project, id: string, by: -1 | 1): Project {
  const from = project.scenes.findIndex((s) => s.id === id);
  const to = from + by;
  const scenes = [...project.scenes];
  const [scene] = scenes.splice(from, 1);
  if (from < 0 || to < 0 || to >= project.scenes.length || !scene) return project;
  scenes.splice(to, 0, scene);
  return withScenes(project, scenes);
}

export function removeScene(project: Project, id: string): Project {
  if (project.scenes.length <= 1) return project;
  return dropUnusedAssets(withScenes(project, project.scenes.filter((s) => s.id !== id)));
}

export function canAdd(project: Project, seconds: number): boolean {
  return project.scenes.length < LIMITS.scenes && totalDuration(project) + seconds <= LIMITS.totalSeconds;
}

export function insertAfter(project: Project, id: string, scene: Scene): Project {
  if (!canAdd(project, scene.duration)) return project;
  const at = project.scenes.findIndex((s) => s.id === id) + 1 || project.scenes.length;
  return withScenes(project, [...project.scenes.slice(0, at), scene, ...project.scenes.slice(at)]);
}

/** Put a screenshot into one scene. */
export function assignAsset(project: Project, sceneId: string, asset: Asset): Project {
  const scenes = project.scenes.map((s) =>
    s.id === sceneId && s.type === "screenshot" ? { ...s, assetId: asset.id } : s,
  );
  return dropUnusedAssets({ ...project, assets: [...project.assets, asset], scenes });
}

/** Fill the empty screenshot scenes in order, then add new scenes for the rest. */
export function placeAssets(project: Project, assets: Asset[]): Project {
  const waiting = [...assets];
  const scenes = project.scenes.map((s) => {
    if (s.type !== "screenshot" || s.assetId || !waiting.length) return s;
    return { ...s, assetId: waiting.shift()?.id ?? null };
  });
  let next: Project = { ...project, assets: [...project.assets, ...assets], scenes };
  for (const asset of waiting) {
    const last = next.scenes.findLast((s) => s.type === "screenshot") ?? next.scenes[0];
    next = insertAfter(next, last?.id ?? "", createScene("screenshot", { assetId: asset.id }));
  }
  return dropUnusedAssets(next);
}

export function applyTemplate(project: Project, scenes: Scene[]): Project {
  // Keep the imported screenshots, in order.
  const used = project.scenes.flatMap((s) => (s.type === "screenshot" && s.assetId ? [s.assetId] : []));
  const assets = project.assets.filter((a) => used.includes(a.id));
  assets.sort((a, b) => used.indexOf(a.id) - used.indexOf(b.id));
  return placeAssets({ ...project, scenes, assets: [] }, assets);
}

function dropUnusedAssets(project: Project): Project {
  const used = new Set(project.scenes.map((s) => (s.type === "screenshot" ? s.assetId : null)));
  return { ...project, assets: project.assets.filter((a) => used.has(a.id)) };
}
