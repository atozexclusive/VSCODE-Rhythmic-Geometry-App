import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import { createModulationTransition } from '../lib/riffModulationTransition';

type Session = {
  original: RiffCycleStudy;
  plan: NonNullable<ReturnType<typeof createModulationTransition>>;
  stage: number;
  lastProgress: number;
};

export function useModulationTransition(study: RiffCycleStudy, active: boolean,
  playback: MutableRefObject<{ referenceProgress: number }>,
  onChange: (study: RiffCycleStudy) => void, onRestart: () => void, suspended = false) {
  const session = useRef<Session | null>(null);
  const latest = useRef({ study, onChange, onRestart });
  latest.current = { study, onChange, onRestart };
  const [stage, setStage] = useState<number | null>(null);

  const stop = useCallback(() => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    setStage(null);
    latest.current.onChange({ ...current.original, playing: false });
    latest.current.onRestart();
  }, []);

  const play = useCallback((subdivision: number, scene?: RiffCycleStudy) => {
    const original = scene ?? session.current?.original ?? latest.current.study;
    const plan = createModulationTransition(original, subdivision);
    if (!plan) return;
    session.current = { original, plan, stage: 0, lastProgress: 0 };
    setStage(0);
    // Clear the shared clock immediately; the restart token resets all bloom/audio state.
    playback.current.referenceProgress = 0;
    latest.current.onRestart();
    latest.current.onChange(plan.stages[0]);
  }, [playback]);

  const keep = useCallback(() => {
    const current = session.current;
    if (!current || current.stage !== 4) return;
    session.current = null;
    setStage(null);
    latest.current.onChange(current.plan.result);
    latest.current.onRestart();
  }, []);

  useEffect(() => {
    if (suspended) return;
    if (!active) { stop(); return; }
    if (stage === null || stage === 4) return;
    let frame = 0;
    const tick = () => {
      const current = session.current;
      if (current && current.stage < 4) {
        const live = latest.current.study;
        const progress = playback.current.referenceProgress;
        if (!live.modulation || progress + 1e-6 < current.lastProgress) { stop(); return; }
        current.lastProgress = progress;
        if (live.playing) {
          const next = Math.min(4,current.plan.stageBoundaries.filter(boundary=>progress+1e-8>=boundary).length-1);
          if (next !== current.stage) {
            current.stage = next;
            setStage(next);
            latest.current.onChange(next === 4 ? { ...current.plan.stages[3], playing: false } : current.plan.stages[next]);
          }
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, playback, stop, stage, suspended]);

  return { stage, play, stop, keep, getExportPlan: () => session.current?.plan ?? null };
}
