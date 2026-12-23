import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { LIMITS } from "../core/limits.ts";
import { SCENE_LABELS, type Aspect, type Project, type SceneType } from "../core/model.ts";
import { parseProject } from "../core/project-file.ts";
import { TEMPLATES, createProject, createScene } from "../core/templates.ts";
import { momentAt, sceneStart, totalDuration } from "../core/timeline.ts";
import { BrandPanel } from "./BrandPanel.tsx";
import { ExportDialog } from "./ExportDialog.tsx";
import { Preview } from "./Preview.tsx";
import { SceneInspector } from "./SceneInspector.tsx";
import { Timeline } from "./Timeline.tsx";
import { importImage, openProject, saveProject } from "./files.ts";
import { applyTemplate, assignAsset, canAdd, initialState, insertAfter, placeAssets, reducer } from "./state.ts";
import { usePictures } from "./usePictures.ts";
import { usePlayback } from "./usePlayback.ts";

const SCENE_TYPES = Object.keys(SCENE_LABELS) as SceneType[];

export function App() {
  const [state, dispatch] = useReducer(reducer, undefined, () => initialState(createProject()));
  const { project, selectedId } = state;
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const pictures = usePictures(project);
  const duration = totalDuration(project);
  const playback = usePlayback(duration);
  const { seek, pause } = playback;
  const imageInput = useRef<HTMLInputElement>(null);
  const projectInput = useRef<HTMLInputElement>(null);
  const dirty = project !== state.saved;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // While playing, the selection follows the scene on screen.
  const playingId = playback.playing ? momentAt(project, playback.time).scene.id : null;
  const activeId = playingId ?? selectedId;
  const selected = useMemo(
    () => project.scenes.find((s) => s.id === activeId) ?? project.scenes[0],
    [project.scenes, activeId],
  );

  const show = useCallback(
    (p: Project, id: string) => {
      const index = p.scenes.findIndex((s) => s.id === id);
      const scene = p.scenes[index];
      pause();
      // Jump to a moment where everything in the scene is visible.
      if (scene) seek(sceneStart(p, index) + scene.duration * 0.7);
    },
    [pause, seek],
  );

  const select = (id: string) => {
    dispatch({ type: "select", id });
    show(project, id);
  };

  const edit = (change: (p: Project) => Project, key?: string) =>
    dispatch({ type: "edit", change, ...(key ? { key: `${activeId}:${key}` } : {}) });

  /** Structural edits also move the preview to the scene they concern. */
  const editAndShow = (change: (p: Project) => Project, id: string) => {
    const next = change(project);
    if (next === project) return;
    dispatch({ type: "edit", change: () => next, select: id });
    show(next, id);
  };

  const addScene = (type: SceneType) => {
    const scene = createScene(type);
    if (!canAdd(project, scene.duration)) {
      setMessage({
        kind: "error",
        text: `A reel can have ${LIMITS.scenes} scenes and last ${LIMITS.totalSeconds} seconds.`,
      });
      return;
    }
    editAndShow((p) => insertAfter(p, activeId, scene), scene.id);
  };

  const importScreenshots = async (files: File[], sceneId?: string) => {
    if (!files.length) return;
    setMessage(null);
    const room = LIMITS.assets - project.assets.length;
    const results = await Promise.allSettled(files.slice(0, sceneId ? 1 : room).map(importImage));
    const assets = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const errors = results.flatMap((r) => (r.status === "rejected" ? [String((r.reason as Error).message)] : []));
    if (!sceneId && files.length > room) errors.push(`A reel can hold ${LIMITS.assets} screenshots.`);
    const [first] = assets;
    if (first) {
      dispatch({
        type: "edit",
        change: (p) => (sceneId ? assignAsset(p, sceneId, first) : placeAssets(p, assets)),
      });
    }
    if (errors.length) setMessage({ kind: "error", text: errors.join(" ") });
    else if (!sceneId) {
      setMessage({ kind: "info", text: `Imported ${assets.length} screenshot${assets.length === 1 ? "" : "s"}.` });
    }
  };

  const discardOk = () => !dirty || window.confirm("Discard the changes you have not saved?");

  const load = (next: Project) => {
    dispatch({ type: "load", project: next, saved: true });
    pause();
    seek(0);
    setMessage(null);
  };

  const open = async (file: File | undefined) => {
    if (!file || !discardOk()) return;
    try {
      load(await openProject(file));
    } catch (error) {
      setMessage({ kind: "error", text: (error as Error).message });
    }
  };

  const openDemo = async () => {
    if (!discardOk()) return;
    try {
      const response = await fetch("/demo/fernway.reel.json");
      if (!response.ok) throw new Error();
      load(parseProject(await response.text()));
    } catch {
      setMessage({ kind: "error", text: "The demo project could not be opened." });
    }
  };

  const save = () => {
    saveProject(project);
    dispatch({ type: "saved", project });
  };

  return (
    <div className="app">
      <header className="topbar">
        <h1>Release Reel</h1>
        <input
          className="project-name"
          aria-label="Project name"
          value={project.name}
          maxLength={LIMITS.shortText}
          onChange={(e) => {
            const name = e.target.value;
            edit((p) => ({ ...p, name }), "name");
          }}
        />
        {dirty && <span className="unsaved">Unsaved changes</span>}
        <div className="spacer" />
        <button onClick={() => dispatch({ type: "undo" })} disabled={!state.past.length}>
          Undo
        </button>
        <button onClick={() => dispatch({ type: "redo" })} disabled={!state.future.length}>
          Redo
        </button>
        <button onClick={() => void openDemo()}>Open demo</button>
        <button onClick={() => projectInput.current?.click()}>Open project</button>
        <button onClick={save}>Save project</button>
        <button
          className="primary"
          onClick={() => {
            pause();
            setExporting(true);
          }}
        >
          Export
        </button>
        <input
          ref={projectInput}
          type="file"
          accept=".json,application/json"
          hidden
          data-testid="project-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            void open(file);
          }}
        />
      </header>

      {message && (
        <p className={`message ${message.kind}`} role={message.kind === "error" ? "alert" : "status"}>
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)}>Dismiss</button>
        </p>
      )}

      <aside className="panel left" aria-label="Project">
        <section>
          <h2>Screenshots</h2>
          <button className="wide" onClick={() => imageInput.current?.click()}>
            Import screenshots
          </button>
          <p className="hint">PNG, JPEG or WebP. They fill the empty screenshot scenes in order.</p>
          <input
            ref={imageInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            hidden
            data-testid="image-input"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              void importScreenshots(files);
            }}
          />
        </section>
        <section>
          <h2>Add a scene</h2>
          <div className="grid2">
            {SCENE_TYPES.map((type) => (
              <button key={type} onClick={() => addScene(type)}>
                {SCENE_LABELS[type]}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h2>Start from a template</h2>
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              className="template"
              onClick={() => {
                const next = applyTemplate(project, t.scenes());
                editAndShow(() => next, next.scenes[0]?.id ?? "");
              }}
            >
              <strong>{t.name}</strong>
              <span>{t.description}</span>
            </button>
          ))}
          <p className="hint">Replaces the scenes and keeps your screenshots. You can undo it.</p>
        </section>
        <section>
          <h2>Format</h2>
          <label className="field">
            <span>Shape</span>
            <select
              value={project.aspect}
              onChange={(e) => {
                const aspect = e.target.value as Aspect;
                edit((p) => ({ ...p, aspect }));
              }}
            >
              <option value="16:9">Wide 16:9</option>
              <option value="1:1">Square 1:1</option>
              <option value="9:16">Tall 9:16</option>
            </select>
          </label>
        </section>
        <BrandPanel brand={project.brand} onChange={(brand, key) => edit((p) => ({ ...p, brand }), key)} />
      </aside>

      <main
        className="stage"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void importScreenshots([...e.dataTransfer.files]);
        }}
      >
        <Preview project={project} pictures={pictures} playback={playback} duration={duration} />
        <Timeline project={project} selectedId={selected?.id ?? ""} time={playback.time} onSelect={select} />
      </main>

      <aside className="panel right" aria-label="Scene settings">
        {selected && (
          <SceneInspector
            key={selected.id}
            project={project}
            scene={selected}
            onEdit={edit}
            onEditAndShow={editAndShow}
            onImport={(file) => void importScreenshots([file], selected.id)}
          />
        )}
      </aside>

      {exporting && <ExportDialog project={project} pictures={pictures} onClose={() => setExporting(false)} />}
    </div>
  );
}
