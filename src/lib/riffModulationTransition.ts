import type { RiffCycleStudy } from './riffCycleStudy';
import { implyModulation, establishModulationTempo, canAdoptModulation, modulationRelationship } from './riffModulation';

export const MODULATION_TRANSITION_STAGES = ['Original', 'Overlap', 'Imply', 'Adopt Tempo'] as const;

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
    modulation: { ...m, adopted: false, preview: false, implied: false, tempoEstablished: false, riffGrid: m.adopted ? undefined : m.riffGrid,
      origin: 0, sourceOrigin: 0, sourceSoundEnabled: true, newSoundEnabled: true },
  };
  if (!canAdoptModulation(original)) return null;
  const both: RiffCycleStudy = { ...original, modulation: { ...original.modulation!, preview: true } };
  const implied = implyModulation(original);
  const configured = {...implied,modulation:{...implied.modulation!,riffGrid:{subdivision:subdivision as 4|8|12|16|20|32,stepSteps:modulationRelationship(original).sourceSteps*4/subdivision,origin:0}}};
  if (![4,8,12,16,20,32].includes(subdivision)) return null;
  const fitted = establishModulationTempo(configured);
  if (!fitted.modulation?.riffGrid) return null;
  const relation = modulationRelationship(original);
  const stageSteps = relation.cycleSteps * 4;
  const stageBoundaries = [0,stageSteps,stageSteps*2,stageSteps*3,stageSteps*4];
  const fittedStage: RiffCycleStudy = { ...fitted, modulation: { ...fitted.modulation,
    riffGrid: { ...fitted.modulation.riffGrid, origin: stageBoundaries[3] } } };
  return {
    stages: [original,both,implied,fittedStage],
    stageSteps,
    stageBoundaries,
    // Keep restores the user's restart policy after the uninterrupted preview.
    result: { ...fitted, playing: false, riff: { ...fitted.riff, resetMode: study.riff.resetMode } },
  };
}

export function modulationTransitionStage(progress: number, stageSteps: number) {
  return Math.min(4, Math.max(0, Math.floor((progress + 1e-8) / stageSteps)));
}
