import type { RiffCycleStudy } from './riffCycleStudy';
import { adoptModulation, canAdoptModulation, fitModulationRiff, modulationRelationship } from './riffModulation';

export const MODULATION_TRANSITION_STAGES = ['Original', 'Both pulses', 'New pulse', 'Fitted riff'] as const;

/** A temporary performance in the same source-clock units as the audio engine. */
export function createModulationTransition(study: RiffCycleStudy, subdivision = 16) {
  const m = study.modulation;
  if (!m) return null;
  const previous = m.adopted ? m.previous : undefined;
  const original: RiffCycleStudy = {
    ...study, playing: true,
    reference: previous ? { ...study.reference, bpm: previous.bpm, clockScale: previous.clockScale } : study.reference,
    // A full shared cycle must be allowed to finish during this preview.
    riff: { ...study.riff, resetMode: 'free' },
    modulation: { ...m, adopted: false, preview: false, riffGrid: m.adopted ? undefined : m.riffGrid,
      origin: 0, sourceOrigin: 0, sourceSoundEnabled: true, newSoundEnabled: true },
  };
  if (!canAdoptModulation(original)) return null;
  const both: RiffCycleStudy = { ...original, modulation: { ...original.modulation!, preview: true } };
  const adoptedPulse = adoptModulation(both);
  const adopted = { ...adoptedPulse, modulation: { ...adoptedPulse.modulation!, riffGrid: both.modulation?.riffGrid } };
  const fitted = fitModulationRiff(adopted, subdivision);
  if (!fitted.modulation?.riffGrid) return null;
  const relation = modulationRelationship(original);
  const stageSteps = relation.cycleSteps * 4;
  const stageBoundaries = [0,stageSteps,stageSteps*2,stageSteps*3,stageSteps*4];
  const fittedStage: RiffCycleStudy = { ...fitted, modulation: { ...fitted.modulation,
    riffGrid: { ...fitted.modulation.riffGrid, origin: stageBoundaries[3] } } };
  return {
    stages: [original,both,adopted,fittedStage],
    stageSteps,
    stageBoundaries,
    // Keep restores the user's restart policy after the uninterrupted preview.
    result: { ...fitted, playing: false, riff: { ...fitted.riff, resetMode: study.riff.resetMode } },
  };
}

export function modulationTransitionStage(progress: number, stageSteps: number) {
  return Math.min(4, Math.max(0, Math.floor((progress + 1e-8) / stageSteps)));
}
