import type { RiffCycleStudy } from './riffCycleStudy';
import { getReferenceStepsPerSecond } from './riffCycleStudy';
import type { createModulationTransition } from './riffModulationTransition';
export type ModulationTransitionPlan = NonNullable<ReturnType<typeof createModulationTransition>>;

/** Preserve the musical intro, complete stage cycles and finale, regardless of clip preset. */
export function fitModulationSequence(plan: ModulationTransitionPlan, _seconds?: number) {
  const rate = getReferenceStepsPerSecond(plan.stages[0].reference);
  const boundaries = [...plan.stageBoundaries];
  return { stages: plan.stages, boundaries, rate, seconds: boundaries[boundaries.length - 1] / rate };
}
export type ModulationExportSequence = ReturnType<typeof fitModulationSequence>;
export function modulationExportStudyAt(sequence: ModulationExportSequence, progress: number): RiffCycleStudy {
  const index = Math.min(sequence.stages.length - 1,Math.max(0,sequence.boundaries.filter(boundary=>progress>=boundary).length-1));
  return sequence.stages[index];
}

/** Split one clock tick at stage boundaries; the boundary beat belongs to the next stage. */
export function modulationSequenceWindows(sequence: ModulationExportSequence, after: number, through: number) {
  return sequence.stages.flatMap((study, index) => {
    const start = sequence.boundaries[index], end = sequence.boundaries[index + 1];
    const windowAfter = Math.max(after, start - 1e-6);
    const windowThrough = Math.min(through, end - 1e-7);
    return windowThrough > windowAfter ? [{ study, after: windowAfter, through: windowThrough }] : [];
  });
}
