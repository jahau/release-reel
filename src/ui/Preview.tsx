import { useEffect, useRef } from "react";
import { DIMENSIONS, type Project } from "../core/model.ts";
import { renderFrame, type Picture, type RenderTarget } from "../core/render.ts";
import { createTarget } from "../export/run.ts";
import type { Playback } from "./usePlayback.ts";

interface Props {
  project: Project;
  pictures: ReadonlyMap<string, Picture>;
  playback: Playback;
  duration: number;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

export function Preview({ project, pictures, playback, duration }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<RenderTarget | null>(null);
  const { width, height } = DIMENSIONS[project.aspect];
  const { time, playing } = playback;

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d", { alpha: false });
    if (!element || !ctx) return;
    const { width: w, height: h } = element;
    renderFrame(
      {
        ctx,
        width: w,
        height: h,
        layer: () => {
          if (layer.current?.width !== w || layer.current.height !== h) layer.current = createTarget(w, h);
          return layer.current.ctx;
        },
      },
      project,
      pictures,
      time,
    );
  }, [project, pictures, time, width, height]);

  return (
    <section className="preview" aria-label="Preview">
      <div className="canvas-box">
        <canvas
          ref={canvas}
          width={width / 1.5}
          height={height / 1.5}
          role="img"
          aria-label={`Preview at ${clock(time)}`}
        />
      </div>
      <div className="transport">
        <button className="play" onClick={playing ? playback.pause : playback.play}>
          {playing ? "Pause" : "Play"}
        </button>
        <input
          type="range"
          aria-label="Position"
          min={0}
          max={duration}
          step={0.05}
          value={time}
          onChange={(e) => {
            playback.pause();
            playback.seek(Number(e.target.value));
          }}
        />
        <output>
          {clock(time)} / {clock(duration)}
        </output>
      </div>
    </section>
  );
}
