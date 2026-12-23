import { useRef } from "react";
import { LIMITS } from "../core/limits.ts";
import { SCENE_LABELS, newId, type Project, type Scene, type SceneOf } from "../core/model.ts";
import { canAdd, insertAfter, moveScene, removeScene, updateScene } from "./state.ts";

interface Props {
  project: Project;
  scene: Scene;
  onEdit: (change: (p: Project) => Project, key?: string) => void;
  onEditAndShow: (change: (p: Project) => Project, id: string) => void;
  onImport: (file: File) => void;
}

interface TextProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  long?: boolean;
}

function Text({ label, value, onChange, long }: TextProps) {
  return (
    <label className="field">
      <span>{label}</span>
      {long ? (
        <textarea rows={3} maxLength={LIMITS.longText} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input maxLength={LIMITS.shortText} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: Record<T, string>;
  onChange: (value: T) => void;
}

function Select<T extends string>({ label, value, options, onChange }: SelectProps<T>) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {(Object.entries(options) as [T, string][]).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

interface SecondsProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

function Seconds({ label, value, min, max, step, onChange }: SecondsProps) {
  return (
    <label className="field">
      <span>
        {label} <output>{value} s</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function SceneInspector({ project, scene, onEdit, onEditAndShow, onImport }: Props) {
  const index = project.scenes.indexOf(scene);
  const set = (fields: Partial<Scene>, key?: string) => onEdit((p) => updateScene(p, scene.id, fields), key);
  return (
    <>
      <h2>
        Scene {index + 1}: {SCENE_LABELS[scene.type]}
      </h2>
      <div className="row">
        <button disabled={index === 0} onClick={() => onEditAndShow((p) => moveScene(p, scene.id, -1), scene.id)}>
          Move earlier
        </button>
        <button
          disabled={index === project.scenes.length - 1}
          onClick={() => onEditAndShow((p) => moveScene(p, scene.id, 1), scene.id)}
        >
          Move later
        </button>
        <button
          disabled={!canAdd(project, scene.duration)}
          onClick={() => {
            const copy = { ...structuredClone(scene), id: newId() };
            onEditAndShow((p) => insertAfter(p, scene.id, copy), copy.id);
          }}
        >
          Duplicate
        </button>
        <button
          className="danger"
          disabled={project.scenes.length === 1}
          onClick={() => {
            const next = project.scenes[index + 1] ?? project.scenes[index - 1];
            onEditAndShow((p) => removeScene(p, scene.id), next?.id ?? "");
          }}
        >
          Delete
        </button>
      </div>

      {scene.type === "title" && (
        <>
          <Text label="Small text above" value={scene.eyebrow} onChange={(eyebrow) => set({ eyebrow }, "eyebrow")} />
          <Text label="Headline" value={scene.heading} onChange={(heading) => set({ heading }, "heading")} />
          <Text label="Text" long value={scene.text} onChange={(text) => set({ text }, "text")} />
        </>
      )}
      {scene.type === "screenshot" && (
        <ScreenshotFields project={project} scene={scene} set={set} onImport={onImport} />
      )}
      {scene.type === "features" && <FeatureFields scene={scene} set={set} />}
      {scene.type === "outro" && (
        <>
          <Text label="Headline" value={scene.heading} onChange={(heading) => set({ heading }, "heading")} />
          <Text label="Command" value={scene.command} onChange={(command) => set({ command }, "command")} />
          <Text label="Link" value={scene.link} onChange={(link) => set({ link }, "link")} />
        </>
      )}

      <h3>Timing</h3>
      <Seconds
        label="Length"
        value={scene.duration}
        min={LIMITS.sceneSeconds.min}
        max={LIMITS.sceneSeconds.max}
        step={0.5}
        onChange={(duration) => set({ duration }, "duration")}
      />
      {index > 0 && (
        <>
          <Select
            label="Transition in"
            value={scene.transition.type}
            options={{ cut: "Cut", fade: "Fade", slide: "Slide", wipe: "Wipe", zoom: "Zoom" }}
            onChange={(type) => set({ transition: { ...scene.transition, type } })}
          />
          {scene.transition.type !== "cut" && (
            <Seconds
              label="Transition length"
              value={scene.transition.duration}
              min={LIMITS.transitionSeconds.min}
              max={LIMITS.transitionSeconds.max}
              step={0.1}
              onChange={(duration) => set({ transition: { ...scene.transition, duration } }, "transition")}
            />
          )}
        </>
      )}
    </>
  );
}

type Set = (fields: Partial<Scene>, key?: string) => void;

function ScreenshotFields(props: {
  project: Project;
  scene: SceneOf<"screenshot">;
  set: Set;
  onImport: (file: File) => void;
}) {
  const { project, scene, set, onImport } = props;
  const input = useRef<HTMLInputElement>(null);
  const asset = project.assets.find((a) => a.id === scene.assetId);
  return (
    <>
      <p className="asset">
        <span>{asset ? `${asset.name} (${asset.width}×${asset.height})` : "No image yet"}</span>
        <button onClick={() => input.current?.click()}>{asset ? "Replace image" : "Choose image"}</button>
      </p>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        data-testid="scene-image-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onImport(file);
        }}
      />
      <Text label="Caption" long value={scene.caption} onChange={(caption) => set({ caption }, "caption")} />
      <Select
        label="Caption position"
        value={scene.captionPosition}
        options={{ bottom: "Below the image", top: "Above the image" }}
        onChange={(captionPosition) => set({ captionPosition })}
      />
      <Select
        label="Frame"
        value={scene.frame}
        options={{ window: "Window", plain: "Plain" }}
        onChange={(frame) => set({ frame })}
      />
      <Select
        label="Motion"
        value={scene.motion}
        options={{ none: "None", "zoom-in": "Zoom in", "zoom-out": "Zoom out", pan: "Drift sideways" }}
        onChange={(motion) => set({ motion })}
      />
    </>
  );
}

function FeatureFields({ scene, set }: { scene: SceneOf<"features">; set: Set }) {
  const { cards } = scene;
  const change = (id: string, fields: Partial<(typeof cards)[number]>, key: string) =>
    set({ cards: cards.map((c) => (c.id === id ? { ...c, ...fields } : c)) }, `${id}.${key}`);
  return (
    <>
      <Text label="Headline" value={scene.heading} onChange={(heading) => set({ heading }, "heading")} />
      {cards.map((card, i) => (
        <fieldset key={card.id}>
          <legend>Card {i + 1}</legend>
          <Text label="Title" value={card.title} onChange={(title) => change(card.id, { title }, "title")} />
          <Text label="Text" long value={card.text} onChange={(text) => change(card.id, { text }, "text")} />
          <button
            disabled={cards.length === 1}
            onClick={() => set({ cards: cards.filter((c) => c.id !== card.id) })}
          >
            Remove card {i + 1}
          </button>
        </fieldset>
      ))}
      <button
        className="wide"
        disabled={cards.length >= LIMITS.cards}
        onClick={() => set({ cards: [...cards, { id: newId(), title: "Another feature", text: "" }] })}
      >
        Add card
      </button>
    </>
  );
}
