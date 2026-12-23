import { SCENE_LABELS, type Project, type Scene } from "../core/model.ts";
import { totalDuration } from "../core/timeline.ts";

interface Props {
  project: Project;
  selectedId: string;
  time: number;
  onSelect: (id: string) => void;
}

export function sceneSummary(scene: Scene): string {
  const text = scene.type === "screenshot" ? scene.caption : scene.heading;
  if (scene.type === "screenshot" && !scene.assetId) return "No image yet";
  return text.trim() || "No text";
}

export function Timeline({ project, selectedId, time, onSelect }: Props) {
  const total = totalDuration(project);
  return (
    <nav className="timeline" aria-label="Timeline">
      <ol>
        {project.scenes.map((scene, i) => (
          <li key={scene.id} style={{ flexGrow: scene.duration }}>
            <button
              className={`clip ${scene.type}`}
              aria-current={scene.id === selectedId}
              onClick={() => onSelect(scene.id)}
            >
              <strong>
                {i + 1}. {SCENE_LABELS[scene.type]}
              </strong>
              <span>{sceneSummary(scene)}</span>
              <small>
                {scene.duration} s{i > 0 && scene.transition.type !== "cut" && ` · ${scene.transition.type}`}
              </small>
            </button>
          </li>
        ))}
        <li className="playhead" aria-hidden="true" style={{ left: `${(time / total) * 100}%` }} />
      </ol>
    </nav>
  );
}
