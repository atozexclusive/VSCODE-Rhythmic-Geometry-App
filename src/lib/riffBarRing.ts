import {getEffectiveResetBarCount,getReferenceStepsPerBar,type RiffCycleStudy} from './riffCycleStudy';

/** Bar time remains independent of the riff's step count and subdivisions. */
export function riffBarRingProgress(study:RiffCycleStudy,referenceProgress:number) {
  const bars=getEffectiveResetBarCount(study) ?? 1;
  const stepsPerBar=getReferenceStepsPerBar(study.reference);
  const cycleSteps=bars*stepsPerBar;
  const phase=((referenceProgress%cycleSteps)+cycleSteps)%cycleSteps/stepsPerBar;
  return {bars,bar:Math.min(Math.ceil(bars)-1,Math.floor(phase)),phase,segments:Array.from({length:Math.ceil(bars)},(_,i)=>({start:i/bars,end:Math.min(bars,i+1)/bars}))};
}
