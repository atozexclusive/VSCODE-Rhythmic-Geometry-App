import type { RiffCycleStudy } from './riffCycleStudy';
import { implyModulation, establishModulationTempo, canAdoptModulation, modulationRelationship } from './riffModulation';

export const MODULATION_TRANSITION_STAGES = ['Main · pulse only', 'Main · subdivisions', 'Both · subdivisions', 'New · subdivisions', 'New · no subdivisions', 'Outer · no subdivisions', 'Outer · subdivisions'] as const;

export const DEFAULT_TRANSITION_REPETITIONS = [2, 2, 2, 2, 2, 2, 4] as const;
export function modulationTransitionRepetitions(values?: readonly number[]) {
  return DEFAULT_TRANSITION_REPETITIONS.map((fallback, index) => {
    const value = values?.[index];
    return value !== undefined && Number.isFinite(value) ? Math.max(1, Math.min(32, Math.round(value))) : fallback;
  });
}

/** Keep the user's riff visibility and mute choices through every handoff. */
export function preserveTransitionRiffSettings(stage: RiffCycleStudy, source: RiffCycleStudy): RiffCycleStudy {
  return { ...stage, riff: { ...stage.riff, soundEnabled: source.riff.soundEnabled },
    modulation: stage.modulation ? { ...stage.modulation, hideRiff: source.modulation?.hideRiff } : undefined };
}

/** A temporary performance in the same source-clock units as the audio engine. */
export function createModulationTransition(study: RiffCycleStudy, subdivision = 16, repeatCounts?: readonly number[]) {
  const m = study.modulation;
  if (!m) return null;
  const previous = m.adopted ? m.previous : undefined;
  const original: RiffCycleStudy = {
    ...study, playing: true, pulseLayerVisible: true, subdivisionSoundEnabled: true,
    reference: previous ? { ...study.reference, bpm: previous.bpm, clockScale: previous.clockScale } : study.reference,
    // A full shared cycle must be allowed to finish during this preview.
    riff: { ...study.riff, resetMode: 'free' },
    modulation: { ...m, adopted: false, preview: false, implied: false, tempoEstablished: false, riffGrid: m.adopted ? undefined : m.riffGrid,
      origin: 0, sourceOrigin: 0, transitionOrigin: undefined, subdivisionStart: undefined, stageStart: undefined, sourceVoice: 'source', newVoice: 'new', sourceSoundEnabled: true, newSoundEnabled: true },
  };
  if (!canAdoptModulation(original)) return null;
  const repetitions = modulationTransitionRepetitions(repeatCounts ?? m.transitionRepetitions);
  const introSteps = modulationRelationship(original).cycleSteps * repetitions[0];
  const intro: RiffCycleStudy = { ...original, pulseLayerVisible: false, subdivisionSoundEnabled: false,
    modulation: { ...original.modulation! } };
  original.modulation = { ...original.modulation!, transitionOrigin: introSteps };
  const both: RiffCycleStudy = { ...original, modulation: { ...original.modulation!, preview: true } };
  const implied = implyModulation(original);
  const configured = {...implied,modulation:{...implied.modulation!,riffGrid:{subdivision:subdivision as 4|8|12|16|20|32,stepSteps:modulationRelationship(original).sourceSteps*4/subdivision,origin:0}}};
  if (![4,8,12,16,20,32].includes(subdivision)) return null;
  const fitted = establishModulationTempo(configured);
  if (!fitted.modulation?.riffGrid) return null;
  const stageSteps = modulationRelationship(original).cycleSteps * 2;
  const adoptionBoundary = introSteps + modulationRelationship(original).cycleSteps * repetitions.slice(1, 5).reduce((sum, count) => sum + count, 0);
  const fittedStage: RiffCycleStudy = { ...fitted, pulseLayerVisible: false, subdivisionSoundEnabled: false,
    modulation: { ...fitted.modulation, transitionOrigin: adoptionBoundary,
      riffGrid: { ...fitted.modulation.riffGrid, origin: 0 } } };
  const stages = [intro, original, both, implied,
    { ...implied, pulseLayerVisible: false, subdivisionSoundEnabled: false },
    fittedStage, { ...fittedStage, pulseLayerVisible: true, subdivisionSoundEnabled: true }].map(stage => preserveTransitionRiffSettings(stage, study));
  const stageBoundaries = [0];
  stages.forEach((stage, index) => {
    const duration = modulationRelationship(stage).cycleSteps * repetitions[index];
    stageBoundaries.push(stageBoundaries[stageBoundaries.length - 1] + duration);
  });
  let subdivisionStart: number | undefined;
  stages.forEach((stage, index) => {
    if (stage.pulseLayerVisible && !stages[index - 1]?.pulseLayerVisible) subdivisionStart = stageBoundaries[index];
    stage.modulation = { ...stage.modulation!, stageStart: stageBoundaries[index], subdivisionStart: stage.pulseLayerVisible ? subdivisionStart : undefined };
  });
  return {
    stages, stageSteps, stageBoundaries, repetitions,
    // Keep restores the user's restart policy after the uninterrupted preview.
    result: preserveTransitionRiffSettings({ ...fitted, pulseLayerVisible: true, subdivisionSoundEnabled: true, playing: false,
      modulation: { ...fitted.modulation, transitionOrigin: undefined, subdivisionStart: undefined, stageStart: undefined },
      riff: { ...fitted.riff, resetMode: study.riff.resetMode } }, study),
  };
}

export function modulationTransitionStage(progress: number, boundaries: readonly number[]) {
  return Math.min(boundaries.length - 1, Math.max(0, boundaries.filter(boundary => progress >= boundary).length - 1));
}
