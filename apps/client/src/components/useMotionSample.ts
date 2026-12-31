import { useCallback, useEffect, useRef, useState } from "react";

export const SAMPLE_FPS = 30;
export const SAMPLE_FRAMES = 90;

/** Local sample playback only. The timeline keeps its own clock. */
export function useMotionSample(initial = 0) {
  const [frame, setFrame] = useState(initial);
  const frameRef = useRef(initial);
  const replayEntrance = useRef(initial !== 0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [rate, setRate] = useState(1);
  const updateFrame = useCallback((next: number) => {
    replayEntrance.current = false;
    frameRef.current = next;
    setFrame(next);
  }, []);

  useEffect(() => {
    if (!playing) return;
    let request = 0;
    let started: number | null = null;
    const startFrame = frameRef.current;
    const tick = (now: number) => {
      if (started === null) started = now;
      const elapsed = startFrame + Math.floor((now - started) * SAMPLE_FPS * rate / 1000);
      const next = loop ? elapsed % SAMPLE_FRAMES : Math.min(SAMPLE_FRAMES - 1, elapsed);
      updateFrame(next);
      if (!loop && next === SAMPLE_FRAMES - 1) setPlaying(false);
      else request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [playing, loop, rate, updateFrame]);

  const seek = (target: number) => {
    setPlaying(false);
    updateFrame(Math.max(0, Math.min(SAMPLE_FRAMES - 1, target)));
  };

  const toggle = () => {
    if (!playing && (replayEntrance.current || frameRef.current === SAMPLE_FRAMES - 1)) updateFrame(0);
    setPlaying(!playing);
  };
  return { frame, playing, setPlaying, loop, setLoop, rate, setRate, updateFrame, replayEntrance, seek, toggle };
}
