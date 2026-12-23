import { useEffect, useRef, useState } from "react";
import { QUALITIES, outputSize, type ExportFormat } from "../core/export-settings.ts";
import type { Project } from "../core/model.ts";
import type { Picture } from "../core/render.ts";
import { exportProblem, exportReel, getHealth, type Health } from "../export/run.ts";
import { download, fileName, loadFonts } from "./files.ts";

interface Props {
  project: Project;
  pictures: ReadonlyMap<string, Picture>;
  onClose: () => void;
}

type Status =
  | { kind: "idle" }
  | { kind: "running"; done: number; total: number }
  | { kind: "done"; blob: Blob; url: string; name: string }
  | { kind: "failed"; text: string };

export function ExportDialog({ project, pictures, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [health, setHealth] = useState<Health | string | null>(null);
  const [format, setFormat] = useState<ExportFormat>("mp4");
  const [qualityId, setQualityId] = useState(QUALITIES.mp4[0]?.id ?? "");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const quality = QUALITIES[format].find((q) => q.id === qualityId) ?? QUALITIES[format][0];
  const running = status.kind === "running";

  useEffect(() => {
    dialog.current?.showModal();
    let active = true;
    getHealth().then(
      (h) => active && setHealth(h),
      (e: Error) => active && setHealth(e.message),
    );
    return () => {
      active = false;
      controller.current?.abort();
    };
  }, []);

  const url = status.kind === "done" ? status.url : null;
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);

  const missing =
    typeof health === "string"
      ? health
      : health && !health[format]
        ? health.ffmpeg
          ? "This FFmpeg cannot encode H.264 video. Install a build with libx264, or export a GIF."
          : "FFmpeg was not found. Install it, then open this dialog again."
        : null;
  const problem = missing ?? exportProblem(project, format);

  const start = async () => {
    if (!quality) return;
    const abort = new AbortController();
    controller.current = abort;
    setStatus({ kind: "running", done: 0, total: 1 });
    try {
      await loadFonts(project);
      const progress = (done: number, total: number) => setStatus({ kind: "running", done, total });
      const blob = await exportReel(project, pictures, format, quality, progress, abort.signal);
      setStatus({ kind: "done", blob, url: URL.createObjectURL(blob), name: fileName(project, format) });
    } catch (error) {
      setStatus(abort.signal.aborted ? { kind: "idle" } : { kind: "failed", text: (error as Error).message });
    }
  };

  const reset = (change: () => void) => {
    change();
    setStatus({ kind: "idle" });
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="export-title"
      onClose={onClose}
      onCancel={(e) => {
        if (running) e.preventDefault();
      }}
    >
      <h2 id="export-title">Export</h2>
      <div className="grid2">
        <label className="field">
          <span>File type</span>
          <select
            value={format}
            disabled={running}
            onChange={(e) => {
              const next = e.target.value as ExportFormat;
              reset(() => {
                setFormat(next);
                setQualityId(QUALITIES[next][0]?.id ?? "");
              });
            }}
          >
            <option value="mp4">MP4 video</option>
            <option value="gif">Animated GIF</option>
          </select>
        </label>
        <label className="field">
          <span>Quality</span>
          <select
            value={quality?.id}
            disabled={running}
            onChange={(e) => {
              const next = e.target.value;
              reset(() => setQualityId(next));
            }}
          >
            {QUALITIES[format].map((q) => {
              const { width, height } = outputSize(project.aspect, q.scale);
              return (
                <option key={q.id} value={q.id}>
                  {q.label} ({width}×{height})
                </option>
              );
            })}
          </select>
        </label>
      </div>
      <p className="hint">The file is made on this computer with FFmpeg. Nothing is uploaded.</p>
      {problem && (
        <p className="message error" role="alert">
          {problem}
        </p>
      )}
      {status.kind === "failed" && (
        <p className="message error" role="alert">
          The export failed. {status.text}
        </p>
      )}
      {status.kind === "running" && (
        <div className="progress">
          <progress aria-label="Export progress" value={status.done} max={status.total} />
          <span>
            {status.done < status.total
              ? `${Math.floor((status.done / status.total) * 100)} % of frames drawn`
              : "Finishing the file"}
          </span>
        </div>
      )}
      {status.kind === "done" && (
        <div className="result">
          {status.blob.type === "image/gif" ? (
            <img src={status.url} alt="The exported GIF" />
          ) : (
            <video src={status.url} controls aria-label="The exported video" />
          )}
          <p role="status">
            {status.name}, {(status.blob.size / 1024 / 1024).toFixed(1)} MB
          </p>
        </div>
      )}
      <div className="row end">
        {running ? (
          <button onClick={() => controller.current?.abort()}>Cancel export</button>
        ) : (
          <button onClick={() => dialog.current?.close()}>Close</button>
        )}
        {status.kind === "done" ? (
          <button className="primary" onClick={() => download(status.blob, status.name)}>
            Download
          </button>
        ) : (
          <button className="primary" disabled={running || !health || Boolean(problem)} onClick={() => void start()}>
            {status.kind === "failed" ? "Try again" : "Start export"}
          </button>
        )}
      </div>
    </dialog>
  );
}
