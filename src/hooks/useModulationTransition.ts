import { modulationGroupingCount } from '../lib/riffModulation';
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { createModulationTransitionStatus } from '../lib/modulationTransitionStatus';
import { fitModulationSequence, type ModulationExportSequence } from '../lib/modulationSequenceExport';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import { transitionRows, configureGroup, type TransitionGroup, createModulationTransition, modulationTransitionStage, preserveTransitionRiffSettings } from '../lib/riffModulationTransition';

type Session = {
  original: RiffCycleStudy;
  plan: NonNullable<ReturnType<typeof createModulationTransition>>;
  stage: number;
  lastProgress: number;
  auditionOffset?: number;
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


  const stop = useCallback(() => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    sequenceRef.current = null;
    setStage(null);
    latest.current.onChange({ ...preserveTransitionRiffSettings(current.original, latest.current.study), playing: false });
    latest.current.onRestart();
  }, [status]);

  const play = useCallback((subdivision: number, scene?: RiffCycleStudy, groupIndex?: number) => {
    const original = scene ?? session.current?.original ?? latest.current.study;
    let plan = createModulationTransition(original, subdivision);
    let auditionOffset: number | undefined;
    if (plan && groupIndex !== undefined) {
      const group = plan.groups[groupIndex];
      if (!group?.modulation) return;
      auditionOffset = plan.groups.slice(0,groupIndex).reduce((n,g) => n + transitionRows(g.modulation).length, 0);
      plan = createModulationTransition({ ...group, modulation: { ...group.modulation, nextModulations: [] } },
        groupIndex === 0 ? subdivision : group.modulation.transitionFit);
    }
    if (!plan) return;
    if (groupIndex === undefined) setEnabled(true);

    session.current = { original, plan, auditionOffset, stage: 0, lastProgress: 0 };
    sequenceRef.current = fitModulationSequence(plan);
    status.setCycle(1);
    setStage(auditionOffset ?? 0);
    // Clear the shared clock immediately; the restart token resets all bloom/audio state.
    playback.current.referenceProgress = 0;
    latest.current.onRestart();
    latest.current.onChange(plan.stages[0]);
  }, [playback, status]);

  const keep = useCallback(() => {
    const current = session.current;
    if (!current || current.stage !== current.plan.stages.length) return;
    session.current = null;
    sequenceRef.current = null;
    setStage(null);
    latest.current.onChange(preserveTransitionRiffSettings(current.plan.result, latest.current.study));
    latest.current.onRestart();
  }, [status]);

  const hasSession = session.current !== null;
  useEffect(() => {
    if (suspended) return;
    if (!active) { stop(); return; }
    if (!hasSession) return;

    let frame = 0;
    const tick = () => {
      const current = session.current;
      if (current && current.stage < current.plan.stages.length) {
        const live = latest.current.study;
        const progress = playback.current.referenceProgress;
        if (!live.modulation || progress + 1e-6 < current.lastProgress) { stop(); return; }
        current.lastProgress = progress;
        if (live.playing) {
          const next = modulationTransitionStage(progress, current.plan.stageBoundaries);
          if (next < current.plan.stages.length) {
            const bounds = current.plan.stageBoundaries;
            const fraction = (progress - bounds[next]) / (bounds[next + 1] - bounds[next]);
            status.setCycle(1 + Math.floor(fraction * current.plan.repetitions[next]));
          }
          if (next !== current.stage) {
            current.stage = next;
            if (next === current.plan.stages.length && current.auditionOffset !== undefined) {
              stop();
              return;
            }
            setStage(next + (current.auditionOffset ?? 0));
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
  }, [active, playback, stop, hasSession, suspended, status]);

  const source = session.current?.original ?? study;
  const subdivision = source.modulation?.transitionFit ?? source.modulation?.riffGrid?.subdivision ?? 16;
  return {
    get stage() { return status.getStage(); },
    getStage: status.getStage, subscribe: status.subscribe,
    getStudy: () => {
      const current = session.current;
      return current ? preserveTransitionRiffSettings(current.plan.stages[Math.min(current.stage, current.plan.stages.length - 1)], latest.current.study) : latest.current.study;
    },
    play, stop, keep, enabled, subdivision, sequenceRef, source,
    audition: (index: number) => play(subdivision, undefined, index),
    getCycle: status.getCycle,
    setGroups: (first: TransitionGroup, nextModulations: TransitionGroup[]) => {
      if (session.current || !study.modulation) return;
      const base = first.count !== modulationGroupingCount(study) || first.subdivision !== (study.modulation.groupingSubdivision ?? study.reference.subdivision)
        ? configureGroup(study, first) : study;
      onChange({ ...base, modulation: { ...base.modulation!, transitionRows: first.rows, transitionFit: first.fit, nextModulations } });
    },
    setEnabled: (value: boolean) => { setEnabled(value); if (!value) stop(); },
    getExportPlan: () => {
      if (!active || !enabled) return null;
      const live = latest.current.study;
      const plan = session.current?.auditionOffset !== undefined
        ? createModulationTransition(session.current.original, subdivision)
        : session.current?.plan ?? createModulationTransition(live, subdivision);
      return plan ? { ...plan, stages: plan.stages.map(stage => preserveTransitionRiffSettings(stage, live)),
        result: preserveTransitionRiffSettings(plan.result, live) } : 'invalid' as const;
    },
  };
}
