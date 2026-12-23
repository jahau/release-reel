import { useCallback, useEffect, useMemo, useState } from "react";

export interface Playback {
  time: number;
  playing: boolean;
  play: () => void;
  pause: () => void;
  seek: (time: number) => void;
}

export function usePlayback(duration: number): Playback {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const current = Math.min(time, duration);

  useEffect(() => {
    if (!playing) return;
    let last: number | null = null;
    let frame = requestAnimationFrame(function tick(now) {
      const elapsed = last === null ? 0 : (now - last) / 1000;
      last = now;
      setTime((t) => Math.min(t + elapsed, duration));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, duration]);

  if (playing && time >= duration) setPlaying(false);

  const play = useCallback(() => {
    setTime((t) => (t >= duration ? 0 : t));
    setPlaying(true);
  }, [duration]);
  const pause = useCallback(() => setPlaying(false), []);
  return useMemo(
    () => ({ time: current, playing, play, pause, seek: setTime }),
    [current, playing, play, pause],
  );
}
