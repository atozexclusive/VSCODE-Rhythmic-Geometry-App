import type { RiffCycleStudy } from './riffCycleStudy';
import { getReferenceStepsPerSecond } from './riffCycleStudy';
import type { createModulationTransition } from './riffModulationTransition';
export type ModulationTransitionPlan = NonNullable<ReturnType<typeof createModulationTransition>>;

/** Hold each musical stage for a quarter of the selected clip, without speeding its clock. */
export function fitModulationSequence(plan: ModulationTransitionPlan, seconds: number) {
  const source = plan.stages[0];
  const rate = getReferenceStepsPerSecond(source.reference);
  const stageSteps = seconds * rate / 4;
  const boundaries = Array.from({length:5},(_,i)=>i*stageSteps);
  const stages = plan.stages.map((study,index)=> index===3 && study.modulation?.riffGrid ? {
    ...study,modulation:{...study.modulation,riffGrid:{...study.modulation.riffGrid,origin:boundaries[3]}}
  } : study);
  return { stages, boundaries, rate, seconds };
}
export type ModulationExportSequence = ReturnType<typeof fitModulationSequence>;
export function modulationExportStudyAt(sequence: ModulationExportSequence, progress: number): RiffCycleStudy {
  const index = Math.min(3,Math.max(0,sequence.boundaries.filter(boundary=>progress+1e-8>=boundary).length-1));
  return sequence.stages[index];
}
