import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { createModulationTransitionStatus } from '../lib/modulationTransitionStatus';
import { fitModulationSequence, type ModulationExportSequence } from '../lib/modulationSequenceExport';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import { MODULATION_TRANSITION_STAGES, createModulationTransition, modulationTransitionStage, modulationTransitionRepetitions, preserveTransitionRiffSettings } from '../lib/riffModulationTransition';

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
  const sequenceRef = useRef<ModulationExportSequence | null>(null);
  const latest = useRef({ study, onChange, onRestart });
  latest.current = { study, onChange, onRestart };
  const [status] = useState(createModulationTransitionStatus);
  const { setStage } = status;
  const [enabled, setEnabled] = useState(false);
  const [selectedSubdivision, setSubdivision] = useState<number | null>(null);

  const stop = useCallback(() => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    sequenceRef.current = null;
    setStage(null);
    latest.current.onChange({ ...preserveTransitionRiffSettings(current.original, latest.current.study), playing: false });
    latest.current.onRestart();
  }, [status]);

  const play = useCallback((subdivision: number, scene?: RiffCycleStudy) => {
    const original = scene ?? session.current?.original ?? latest.current.study;
    const plan = createModulationTransition(original, subdivision);
    if (!plan) return;
    setEnabled(true);
    setSubdivision(subdivision);
    session.current = { original, plan, stage: 0, lastProgress: 0 };
    sequenceRef.current = fitModulationSequence(plan);
    setStage(0);
    // Clear the shared clock immediately; the restart token resets all bloom/audio state.
    playback.current.referenceProgress = 0;
    latest.current.onRestart();
    latest.current.onChange(plan.stages[0]);
  }, [playback, status]);

  const keep = useCallback(() => {
    const current = session.current;
    if (!current || current.stage !== MODULATION_TRANSITION_STAGES.length) return;
    session.current = null;
    sequenceRef.current = null;
    setStage(null);
    latest.current.onChange(preserveTransitionRiffSettings(current.plan.result, latest.current.study));
    latest.current.onRestart();
  }, [status]);

  useEffect(() => {
    if (suspended) return;
    if (!active) { stop(); return; }
    if (!enabled) return;
    let frame = 0;
    const tick = () => {
      const current = session.current;
      if (current && current.stage < MODULATION_TRANSITION_STAGES.length) {
        const live = latest.current.study;
        const progress = playback.current.referenceProgress;
        if (!live.modulation || progress + 1e-6 < current.lastProgress) { stop(); return; }
        current.lastProgress = progress;
        if (live.playing) {
          const next = modulationTransitionStage(progress, current.plan.stageBoundaries);
          if (next !== current.stage) {
            current.stage = next;
            setStage(next);
            if (next === current.plan.stages.length) {
              playback.current.referenceProgress = current.plan.stageBoundaries[next];
            }
            // Intermediate stage changes stay in refs. Only completion commits app state.
            if (next === current.plan.stages.length) {
              const finalStudy = { ...current.plan.stages[current.plan.stages.length - 1], playing: false };
              latest.current.onChange(preserveTransitionRiffSettings(finalStudy, live));
            }
          }
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, playback, stop, enabled, suspended, status]);

  const subdivision = selectedSubdivision ?? study.modulation?.riffGrid?.subdivision ?? 16;
  return {
    get stage() { return status.getStage(); },
    getStage: status.getStage, subscribe: status.subscribe,
    getStudy: () => {
      const current = session.current;
      return current ? preserveTransitionRiffSettings(current.plan.stages[Math.min(current.stage, current.plan.stages.length - 1)], latest.current.study) : latest.current.study;
    },
    play, stop, keep, enabled, subdivision, setSubdivision, sequenceRef,
    repetitions: modulationTransitionRepetitions(study.modulation?.transitionRepetitions),
    setRepetitions: (index: number, count: number) => {
      if (session.current && session.current.stage < MODULATION_TRANSITION_STAGES.length) return;
      const live = latest.current.study;
      const source = session.current ? preserveTransitionRiffSettings(session.current.original, live) : live;
      if (!source.modulation) return;
      const repetitions = modulationTransitionRepetitions(live.modulation?.transitionRepetitions);
      repetitions[index] = count;
      session.current = null;
      sequenceRef.current = null;
      setStage(null);
      latest.current.onChange({ ...source, playing: false, modulation: { ...source.modulation,
        transitionRepetitions: modulationTransitionRepetitions(repetitions) } });
    },
    setEnabled: (value: boolean) => { setEnabled(value); if (!value) stop(); },
    getExportPlan: () => {
      if (!active || !enabled) return null;
      const live = latest.current.study;
      const plan = session.current?.plan ?? createModulationTransition(live, subdivision);
      return plan ? { ...plan, stages: plan.stages.map(stage => preserveTransitionRiffSettings(stage, live)),
        result: preserveTransitionRiffSettings(plan.result, live) } : null;
    },
  };
}
