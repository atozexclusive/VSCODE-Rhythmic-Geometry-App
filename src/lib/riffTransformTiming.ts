import { getResetBarCount, getReferenceStepsPerBar, type RiffCycleStudy } from './riffCycleStudy';

/** Transformation clocks stay in source-step units, including after a tempo reinterpretation. */
export function transformationBarSteps(study: RiffCycleStudy): number {
  return getReferenceStepsPerBar(study.reference) * (study.reference.clockScale ?? 1);
}
export function transformationResetSteps(study: RiffCycleStudy): number | null {
  // Preserve bar settings on the riff, but explore pulse relationships without bar resets.
  if (study.modulation || study.morph?.auto?.enabled && study.morph.auto.order?.length) return null;
  const bars = getResetBarCount(study.riff);
  return bars == null ? null : Math.max(1e-6, transformationBarSteps(study) * bars);
}
export function transformationProgress(study: RiffCycleStudy, progress: number): number {
  progress -= study.modulation?.transitionOrigin ?? 0;
  const reset = transformationResetSteps(study);
  if(reset==null) return Math.max(0,progress);
  const phase=((progress%reset)+reset)%reset;
  return phase<1e-8 || reset-phase<1e-8 ? 0 : phase;
}

/** Enumerate exact events in (after, through], restarting every part on the same bar boundary. */
export function transformationEvents(study: RiffCycleStudy, after: number, through: number, period: number, positions: readonly number[]) {
  const events: Array<{time:number;index:number}> = [];
  if (!(period>0) || through<0 || through<after) return events;
  const reset=transformationResetSteps(study);
  const windowLength=reset ?? Infinity;
  const firstWindow=reset == null ? 0 : Math.max(0,Math.floor(Math.max(0,after)/reset));
  const lastWindow=reset == null ? 0 : Math.floor(Math.max(0,through)/reset);
  for(let window=firstWindow;window<=lastWindow;window++) {
    const start=reset == null ? (study.modulation?.transitionOrigin ?? 0) : window*reset;
    const localAfter=after-start, localThrough=Math.min(through-start,windowLength);
    positions.forEach((position,index)=>{
      const firstCycle=Math.max(0,Math.floor((localAfter-position+1e-8)/period)+1);
      const lastCycle=Math.floor((localThrough-position+1e-8)/period);
      for(let cycle=firstCycle;cycle<=lastCycle;cycle++) {
        const local=cycle*period+position, time=start+local;
        if(local < windowLength-1e-8 && time>after+1e-8 && time<=through+1e-8) events.push({time,index});
      }
    });
  }
  return events.sort((a,b)=>a.time-b.time);
}

export function transformedRiffEvents(study: RiffCycleStudy, after: number, through: number) {
  if (!study.morph && !study.modulation) return [];
  const grid = study.modulation?.riffGrid;
  const period = grid ? study.riff.stepCount * grid.stepSteps : study.morph?.original.stepCount ?? study.riff.stepCount;
  const positions = grid ? Array.from({length:study.riff.stepCount},(_,i)=>grid.origin+i*grid.stepSteps)
    : study.morph?.positions ?? Array.from({length:study.riff.stepCount},(_,i)=>i);
  return transformationEvents(study,after,through,period,positions)
    .filter(e=>study.riff.activeSteps[e.index])
    .map(e=>({...e,accented:Boolean(study.riff.accents[e.index])}));
}
