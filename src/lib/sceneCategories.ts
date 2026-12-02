import type { PolyrhythmStudyPreset } from './polyrhythmStudy';
import type { RiffCyclePreset } from './riffCycleStudy';

export function getStudySceneCategory(preset: PolyrhythmStudyPreset): 'grooves' | 'exercises' | 'experiments' {
  if (preset.group === 'grooves') return 'grooves';
  return preset.group === 'advanced' ? 'experiments' : 'exercises';
}

export function getRiffSceneCategory(preset: RiffCyclePreset): 'songs' | 'exercises' | 'experiments' | 'modulation' | 'morph' {
  if (preset.collection === 'morph-lessons') return 'morph';
  if (preset.collection === 'modulation-lessons') return 'modulation';
  if (preset.sceneCategory) return preset.sceneCategory;
  if (preset.catalogTier || preset.id === 'rational-gaze') return 'songs';
  return preset.collection === 'polyrhythm-breakdowns' || preset.id === 'default-riff'
    ? 'exercises' : 'experiments';
}
