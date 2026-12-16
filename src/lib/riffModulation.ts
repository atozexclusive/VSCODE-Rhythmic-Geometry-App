import { transformationEvents, transformationProgress } from './riffTransformTiming';
import { impactRemaining, getVoiceImpactIntensity, REFERENCE_BEAT_FLASH_DURATION, riffAttackDuration } from './riffImpact';
import { getReferenceStepsPerSecond, getPhraseProgressAtReferenceProgress, RIFF_REFERENCE_TEMPO_MIN_BPM, RIFF_REFERENCE_TEMPO_MAX_BPM, RIFF_MAX_STEP_COUNT, type RiffCycleStudy, type RiffCycleSubdivision } from './riffCycleStudy';
import { riffStepPosition } from './riffMorph';

export interface RiffModulationState {
  start: number;
  end: number;
  beatValue: 2 | 4 | 8;
  preview: boolean;
  adopted: boolean;
  implied?: boolean;
  tempoEstablished?: boolean;
  pulseSteps: number;
  groupingSubdivision?: RiffCycleSubdivision;
  origin: number;
  keepRiffTiming?: boolean;
  hideRiff?: boolean;
  connectGrids?: boolean;
  riffGrid?: { subdivision: RiffCycleSubdivision; stepSteps: number; origin: number };
  resetVersion?: number;
  direction?: number;
  proposalKind?: 'reverse' | 'custom';
  entry?: { riff?: RiffCycleStudy['riff']; initialSpan?: { start: number; end: number; beatValue: 2 | 4 | 8 }; reference: RiffCycleStudy['reference']; showReferenceRing: boolean; referenceSoundEnabled: boolean; backbeatSoundEnabled: boolean };
  sourceOrigin?: number;
  /** Source-clock start of the adopted section in a transition performance. */
  transitionOrigin?: number;
  /** First audible/visible subdivision in a transition section, in source-clock steps. */
  subdivisionStart?: number;
  /** Visual history begins here for this sequence stage; the musical clock stays continuous. */
  stageStart?: number;
  transitionRepetitions?: number[];
  transitionRows?: import('./riffModulationTransition').TransitionRow[];
  transitionFit?: number;
  nextModulations?: import('./riffModulationTransition').TransitionGroup[];
  sourceVoice?: ModulationPulseRole;
  newVoice?: ModulationPulseRole;
  sourceSoundEnabled?: boolean;
  newSoundEnabled?: boolean;
  sourceMeter?: { numerator: number; denominator: number; quarterSteps: number };
  previous?: { numerator?: number; denominator?: number; bpm: number; clockScale?: number; showReferenceRing: boolean; referenceSoundEnabled: boolean; backbeatSoundEnabled: boolean };
}

export const riffPeriod = (study: RiffCycleStudy) => study.modulation?.riffGrid ? study.riff.stepCount * study.modulation.riffGrid.stepSteps : study.morph?.original.stepCount ?? study.riff.stepCount;

export function modulationSpan(study: RiffCycleStudy, start: number, end: number) {
  const period = riffPeriod(study);
  const a = study.modulation?.riffGrid ? study.modulation.riffGrid.origin + start * study.modulation.riffGrid.stepSteps : riffStepPosition(study, start) * period;
  const b = study.modulation?.riffGrid ? study.modulation.riffGrid.origin + end * study.modulation.riffGrid.stepSteps : riffStepPosition(study, end) * period;
  return { origin: a, duration: ((b - a + period) % period) || period };
}

export function chooseModulationSpan(study: RiffCycleStudy, start: number, end: number, beatValue: 2 | 4 | 8 = 4): RiffCycleStudy {
  if (![start, end].every(n => Number.isInteger(n) && n >= 0 && n < study.riff.stepCount)) return study;
  if (study.riffSequenceEnabled || study.landingEditEnabled || study.overlay.enabled) return study;
  const base = study.modulation?.adopted ? reverseModulation(study) : study;
  const span = modulationSpan(base, start, end);
  return { ...base, pulseLayerVisible: study.modulation ? study.pulseLayerVisible : false, modulation: {
    entry: base.modulation?.entry ?? { initialSpan:{start,end,beatValue},reference:{...study.reference},showReferenceRing:study.showReferenceRing,referenceSoundEnabled:study.referenceSoundEnabled,backbeatSoundEnabled:study.backbeatSoundEnabled },
    nextModulations: base.modulation?.nextModulations, transitionRows: base.modulation?.transitionRows, transitionFit: base.modulation?.transitionFit,
    transitionRepetitions: base.modulation?.transitionRepetitions,
    riffGrid:base.modulation?.riffGrid,
    resetVersion:base.modulation?.resetVersion,
    direction:base.modulation?.direction,proposalKind:'custom',
    sourceVoice:base.modulation?.sourceVoice,newVoice:base.modulation?.newVoice,
    groupingSubdivision:study.modulation?.riffGrid?.subdivision ?? study.reference.subdivision,
    start, end, beatValue, preview: false, adopted: false,
    pulseSteps: span.duration * beatValue / 4, origin: span.origin,
    sourceOrigin:base.modulation?.sourceOrigin,
    sourceSoundEnabled: base.modulation?.sourceSoundEnabled ?? study.referenceSoundEnabled, newSoundEnabled: base.modulation?.newSoundEnabled,
    sourceMeter: base.modulation?.sourceMeter ?? { numerator: study.reference.numerator, denominator: study.reference.denominator,
      quarterSteps: getReferenceStepsPerSecond(study.reference) * 60 / study.reference.bpm },
  } };
}

/** The active tempo and subdivision define the grid for the next modulation. */
export function currentModulationGrid(study: RiffCycleStudy) {
  const m = study.modulation;
  const subdivision = (!m?.adopted ? m?.groupingSubdivision : undefined) ?? m?.riffGrid?.subdivision ?? study.reference.subdivision;
  const quarterSteps = getReferenceStepsPerSecond(study.reference) * 60 / study.reference.bpm;
  return { subdivision, stepSteps: quarterSteps * 4 / subdivision };
}

export function currentModulationStepCount(study: RiffCycleStudy): number {
  const m = study.modulation;
  if (!m) return 0;
  return m.pulseSteps * 4 / m.beatValue / currentModulationGrid(study).stepSteps;
}

/** Whole steps on today's grid, independent of the riff's original node positions. */
export function chooseModulationSteps(study: RiffCycleStudy, steps: number, beatValue: 2 | 4 | 8 = 4): RiffCycleStudy {
  if (!Number.isInteger(steps) || steps < 1 || steps > RIFF_MAX_STEP_COUNT ||
    study.riffSequenceEnabled || study.landingEditEnabled || study.overlay.enabled) return study;
  const base = study.modulation?.adopted ? reverseModulation(study)
    : study.modulation ? study : chooseModulationSpan(study,0,Math.min(3,study.riff.stepCount-1));
  if (!base.modulation) return study;
  return { ...base, modulation: { ...base.modulation, beatValue, adopted: false, preview: false, implied: false, tempoEstablished: false,
    proposalKind: 'custom', groupingSubdivision:currentModulationGrid(study).subdivision, pulseSteps: steps * currentModulationGrid(study).stepSteps * beatValue / 4,
    origin: base.modulation.sourceOrigin ?? 0,
  } };
}

export function modulationBpm(study: RiffCycleStudy) {
  return study.modulation ? 60 * getReferenceStepsPerSecond(study.reference) / study.modulation.pulseSteps : study.reference.bpm;
}

export function canAdoptModulation(study: RiffCycleStudy) {
  const bpm = modulationBpm(study);
  return Boolean(study.modulation && !study.modulation.adopted && !study.modulation.tempoEstablished && Number.isFinite(bpm) && bpm >= RIFF_REFERENCE_TEMPO_MIN_BPM && bpm <= RIFF_REFERENCE_TEMPO_MAX_BPM);
}

export const modulationRiffSubdivisions = [
  { value: 4, label: 'Quarter notes', short: '1/4' },
  { value: 8, label: 'Eighth notes', short: '1/8' },
  { value: 12, label: 'Eighth-note triplets', short: '1/8 triplet' },
  { value: 16, label: 'Sixteenth notes', short: '1/16' },
  { value: 20, label: 'Quintuplets', short: 'Quintuplets' },
  { value: 32, label: 'Thirty-second notes', short: '1/32' },
] as const;

/** Set up a proposal on the current pulse using the selected subdivision. */
export function chooseModulationSubdivision(study: RiffCycleStudy, subdivision: number): RiffCycleStudy {
  if (!modulationRiffSubdivisions.some(option => option.value === subdivision)) return study;
  const count = Math.max(1, Math.min(RIFF_MAX_STEP_COUNT, Math.round(modulationGroupingCount(study))));
  const base = study.modulation?.adopted ? reverseModulation(study) : study;
  if (!base.modulation) return study;
  const next = chooseModulationSteps({ ...base, modulation: { ...base.modulation,
    groupingSubdivision: subdivision as RiffCycleSubdivision } }, count);
  return next.modulation?.keepRiffTiming ? next : fitModulationRiff(next,subdivision);
}

/** Place the existing hit/rest sequence on the adopted pulse without changing that pulse. */
export function fitModulationRiff(study: RiffCycleStudy, subdivision: number): RiffCycleStudy {
  const m = study.modulation;
  if (!m || !modulationRiffSubdivisions.some(option => option.value === subdivision)) return study;
  return { ...study, modulation: { ...m, keepRiffTiming: false, riffGrid: {
    subdivision: subdivision as RiffCycleSubdivision, stepSteps: (m.adopted ? m.pulseSteps : modulationRelationship(study).sourceSteps) * 4 / subdivision, origin: m.adopted ? m.origin : (m.sourceOrigin ?? 0),
  } } };
}

/** The selector links riff spacing and the proposed pulse on every modulation. */
export function chooseModulationRiffSubdivision(study: RiffCycleStudy, subdivision: number): RiffCycleStudy {
  const m = study.modulation;
  if (!m) return study;
  if ((m.adopted || m.tempoEstablished) && subdivision === (m.riffGrid?.subdivision ?? m.groupingSubdivision ?? study.reference.subdivision) && !m.keepRiffTiming) return study;
  // Selecting a note value exits Keep timing and updates both the proposal and riff.
  return chooseModulationSubdivision({...study,modulation:{...m,keepRiffTiming:false}},subdivision);
}

export function keepModulationRiffTiming(study: RiffCycleStudy): RiffCycleStudy {
  if (!study.modulation) return study;
  return { ...study, modulation: { ...study.modulation, keepRiffTiming: true, riffGrid: undefined } };
}

export function adoptModulation(study: RiffCycleStudy): RiffCycleStudy {
  if (!canAdoptModulation(study)) return study;
  const bpm = modulationBpm(study);
  const fitSubdivision = study.modulation!.keepRiffTiming ? undefined : (study.modulation!.riffGrid?.subdivision ?? 16);
  return { ...study, reference: { ...study.reference, bpm, clockScale: (study.reference.clockScale ?? 1) * study.reference.bpm / bpm },
    modulation: { ...study.modulation!, riffGrid: fitSubdivision ? { subdivision: fitSubdivision, stepSteps: study.modulation!.pulseSteps * 4 / fitSubdivision, origin: study.modulation!.origin } : undefined, adopted: true, preview: false, implied: false, tempoEstablished: false, previous: { numerator: study.reference.numerator, denominator: study.reference.denominator, bpm: study.reference.bpm, clockScale: study.reference.clockScale, showReferenceRing: study.showReferenceRing, referenceSoundEnabled: study.referenceSoundEnabled, backbeatSoundEnabled: study.backbeatSoundEnabled } },
    showReferenceRing: false, referenceSoundEnabled: false, backbeatSoundEnabled: false };
}

/** Perceive the proposed pulse without changing the base clock or riff. */
export function implyModulation(study: RiffCycleStudy): RiffCycleStudy {
  const base = study.modulation?.tempoEstablished || study.modulation?.adopted ? nextModulationProposal(study) : study;
  const m = base.modulation;
  if (!m) return study;
  return {...base,playing:true,modulation:{...m,preview:false,implied:!m.implied}};
}

/** Commit the tempo, then establish it as the outer reference for the next comparison. */
export function establishModulationTempo(study: RiffCycleStudy): RiffCycleStudy {
  if (!study.modulation?.implied || !canAdoptModulation(study)) return study;
  const next = nextModulationProposal(adoptModulation(study));
  return {...next,modulation:{...next.modulation!,preview:false,implied:false,tempoEstablished:true,sourceVoice:'source',newVoice:'new'}};
}

/** Preview never rebases the pair or moves its grid. */
export function toggleModulationPreview(study: RiffCycleStudy): RiffCycleStudy {
  const base = study.modulation?.tempoEstablished ? nextModulationProposal(study) : study;
  const m = base.modulation;
  return m ? {...base,playing:true,modulation:{...m,preview:!m.preview}} : study;
}

/** Switch the leading pulse within the existing relationship. */
export function switchModulationPulse(study: RiffCycleStudy): RiffCycleStudy {
  const m = study.modulation;
  if (!m) return study;
  if (!m.adopted) return adoptModulation(study);
  const bpm = 60 * getReferenceStepsPerSecond(study.reference) / modulationRelationship(study).sourceSteps;
  const subdivision = m.keepRiffTiming ? undefined : (m.riffGrid?.subdivision ?? 16);
  return {...study,reference:{...study.reference,bpm,clockScale:(study.reference.clockScale ?? 1)*study.reference.bpm/bpm},
    modulation:{...m,adopted:false,preview:false,riffGrid:subdivision ? {
      subdivision,stepSteps:modulationRelationship(study).sourceSteps*4/subdivision,origin:m.sourceOrigin ?? 0,
    }:undefined}};
}

export function modulationActionBpm(study: RiffCycleStudy): number {
  return study.modulation?.adopted
    ? 60 * getReferenceStepsPerSecond(study.reference) / modulationRelationship(study).sourceSteps
    : modulationBpm(study);
}

export function modulationGroupingCount(study: RiffCycleStudy): number {
  const m = study.modulation;
  return m ? Number((m.pulseSteps * (m.groupingSubdivision ?? study.reference.subdivision) /
    (modulationRelationship(study).sourceSteps * m.beatValue)).toFixed(8)) : 0;
}

/** Continuous pulse events in source-clock units; never restart at a riff boundary. */
export function modulationEvents(study: RiffCycleStudy, after: number, through: number): number[] {
  const m = study.modulation;
  if (!m || !(m.preview || m.adopted || m.implied) || !(m.pulseSteps > 0) || !Number.isFinite(m.pulseSteps) || through < after) return [];
  return transformationEvents(study,after,through,m.pulseSteps,[m.origin]).map(e=>e.time);
}

export function undoModulation(study: RiffCycleStudy): RiffCycleStudy {
  const previous = study.modulation?.previous;
  if (!previous) return study;
  return exitModulation({...study,reference:{...study.reference,bpm:previous.bpm}});
}

export interface ModulationRelationship {
  sourceSteps: number;
  newSteps: number;
  cycleSteps: number;
  sourceBeats: number;
  newBeats: number;
  gridCount: number;
  gridUnit: number;
}

/** Small rational ratios describe the common cycle without rounding event times. */
function fraction(value: number): [number, number] {
  let x = value, h0 = 0, h1 = 1, k0 = 1, k1 = 0;
  for (let i = 0; i < 32; i++) {
    const a = Math.floor(x), h = a * h1 + h0, k = a * k1 + k0;
    if (k > 1000000) break;
    h0 = h1; h1 = h; k0 = k1; k1 = k;
    const rest = x - a;
    if (Math.abs(h / k - value) < 1e-10 || rest < 1e-12) break;
    x = 1 / rest;
  }
  return [h1, Math.max(1, k1)];
}
const relationshipCache = new WeakMap<RiffCycleStudy, ModulationRelationship>();
export function modulationRelationship(study: RiffCycleStudy): ModulationRelationship {
  const cached = relationshipCache.get(study);
  if (cached) return cached;
  const m = study.modulation;
  const sourceSteps = m?.sourceMeter?.quarterSteps ?? getReferenceStepsPerSecond(study.reference) * 60 / (m?.previous?.bpm ?? study.reference.bpm);
  const newSteps = m?.pulseSteps ?? sourceSteps;
  const [sourceBeats, newBeats] = fraction(newSteps / sourceSteps);
  const cycleSteps = sourceSteps * sourceBeats;
  // Use the smallest shared division of the two pulse streams, independent of
  // the original riff clock. Include offsets so every pulse lands on a grid node.
  const pairGridUnit = cycleSteps / (sourceBeats * newBeats);
  const [, sourcePhaseDivisions] = fraction((m?.sourceOrigin ?? 0) / pairGridUnit);
  const [, newPhaseDivisions] = fraction((m?.origin ?? 0) / pairGridUnit);
  const gcd = (a: number, b: number): number => b === 0 ? a : gcd(b, a % b);
  const phaseDivisions = sourcePhaseDivisions / gcd(sourcePhaseDivisions,newPhaseDivisions) * newPhaseDivisions;
  const gridCount = sourceBeats * newBeats * phaseDivisions;
  const result = { sourceSteps, newSteps, cycleSteps, sourceBeats, newBeats, gridCount, gridUnit: cycleSteps / gridCount };
  relationshipCache.set(study, result);
  return result;
}

/** Adoption promotes the new pulse; the shared tactus positions stay attached to each ring. */
export function modulationShapeLayout(promotion: number) {
  const p = Math.max(0, Math.min(1, promotion));
  return { sourceRadius: .94 - .24 * p, newRadius: .70 + .24 * p, sourceOpacity: .65 - .48 * p };
}

export type ModulationPulseRole = 'source' | 'new';
export function modulationPlaybackStage(study: RiffCycleStudy): 'original' | 'preview' | 'implied' | 'established' | 'adopted' {
  return study.modulation?.preview ? 'preview' : study.modulation?.implied ? 'implied' : study.modulation?.tempoEstablished ? 'established' : study.modulation?.adopted ? 'adopted' : 'original';
}

/** Original + riff, both pulses in preview, then only the adopted pulse. */
export function modulationClickEvents(study: RiffCycleStudy, after: number, through: number) {
  const m = study.modulation;
  const events: Array<{ time: number; role: ModulationPulseRole; voice: ModulationPulseRole; gain: number }> = [];
  if (!m || through < after) return events;
  const stage = modulationPlaybackStage(study);
  if (stage !== 'adopted' && stage !== 'implied' && m.sourceSoundEnabled !== false) {
    const interval = modulationRelationship(study).sourceSteps;
    for (const event of transformationEvents(study,after,through,interval,[m.sourceOrigin ?? 0])) events.push({ time:event.time, role:'source', voice:stage === 'established' ? 'source' : m.sourceVoice ?? 'source', gain:1 });
  }
  if (stage !== 'original' && stage !== 'established' && m.newSoundEnabled !== false) for (const time of modulationEvents(study, after, through)) events.push({ time, role: 'new', voice:m.newVoice ?? 'new', gain: 1 });
  return events.sort((a,b) => a.time-b.time);
}

/** Each note owns its native Riff bloom, so later hits do not cut its release off. */
export function modulationRiffBloom(study: RiffCycleStudy, progress: number, index: number) {
  const grid = study.modulation?.riffGrid;
  const period = grid ? study.riff.stepCount : riffPeriod(study);
  const phase = grid ? getPhraseProgressAtReferenceProgress(study, progress) : study.morph ? transformationProgress(study,progress) % period : getPhraseProgressAtReferenceProgress(study, progress);
  const position = grid ? index : study.morph?.positions[index] ?? index;
  const ageSteps = (phase - position + period) % period;
  const ageMs = ageSteps * (grid?.stepSteps ?? 1) / getReferenceStepsPerSecond(study.reference) * 1000;
  const duration = riffAttackDuration(Boolean(study.riff.accents[index]));
  const remaining = study.playing && study.riff.activeSteps[index] && progress - ageSteps * (grid?.stepSteps ?? 1) >= Math.max((grid?.origin ?? 0), study.modulation?.stageStart ?? 0) - 1e-8
    ? impactRemaining(ageMs, duration) : 0;
  return { remaining, strength: getVoiceImpactIntensity(remaining), duration };
}

/** Rebase the pair around the pulse just adopted; the old reference becomes the next proposal. */
export function reverseModulation(study: RiffCycleStudy, preview = false): RiffCycleStudy {
  const m=study.modulation;
  if(!m?.adopted) return study;
  const pair=modulationRelationship(study);
  const grid = currentModulationGrid(study);
  const reverseCount = pair.sourceSteps / grid.stepSteps;
  const exactReverse = Math.abs(reverseCount - Math.round(reverseCount)) < 1e-8;
  const nextPulseSteps = exactReverse ? pair.sourceSteps
    : Math.max(1, Math.min(RIFF_MAX_STEP_COUNT, Math.round(reverseCount))) * grid.stepSteps;
  const period=riffPeriod(study), origin=m.sourceOrigin ?? 0;
  const indexAt=(position:number)=>Array.from({length:study.riff.stepCount},(_,i)=>i)
    .find(i=>Math.abs((m.riffGrid ? m.riffGrid.origin+i*m.riffGrid.stepSteps : riffStepPosition(study,i)*period)-((position%period)+period)%period)<1e-8);
  const entry=m.entry ?? {reference:{...study.reference,bpm:m.previous?.bpm ?? study.reference.bpm,clockScale:m.previous?.clockScale},
    showReferenceRing:m.previous?.showReferenceRing ?? true,referenceSoundEnabled:m.previous?.referenceSoundEnabled ?? true,backbeatSoundEnabled:m.previous?.backbeatSoundEnabled ?? false};
  return {...study,modulation:{...m,entry,adopted:false,preview,origin,sourceOrigin:m.origin,beatValue:4,groupingSubdivision:currentModulationGrid(study).subdivision,
    start:indexAt(origin) ?? m.start,end:indexAt(origin+pair.sourceSteps) ?? m.end,
    pulseSteps:nextPulseSteps,
    sourceMeter:{numerator:study.reference.numerator,denominator:study.reference.denominator,quarterSteps:pair.newSteps},
    sourceVoice:m.newVoice ?? 'new',newVoice:m.sourceVoice ?? 'source',
    sourceSoundEnabled:m.newSoundEnabled,newSoundEnabled:m.sourceSoundEnabled,
    direction:(m.direction ?? 0)+1,proposalKind:exactReverse ? 'reverse' : 'custom',
  }};
}
/** Continue with the selected count on the newly active grid, rather than proposing a reverse. */
export function nextModulationProposal(study: RiffCycleStudy): RiffCycleStudy {
  const m = study.modulation;
  if (m?.tempoEstablished) return chooseModulationSteps(study,modulationGroupingCount(study));
  if (!m?.adopted) return study;
  const sourceQuarter = modulationRelationship(study).sourceSteps;
  const subdivision = m.groupingSubdivision ?? study.reference.subdivision;
  const count = Math.max(1, Math.min(RIFF_MAX_STEP_COUNT,
    Math.round(m.pulseSteps * subdivision / (sourceQuarter * m.beatValue))));
  return chooseModulationSteps(study, count);
}

export function nextModulationBpm(study: RiffCycleStudy): number {
  return study.modulation?.adopted ? modulationBpm(nextModulationProposal(study)) : modulationBpm(study);
}

/** Return to the entry meter/grid, applying only the newly adopted tempo. */
export function exitModulation(study: RiffCycleStudy): RiffCycleStudy {
  const m=study.modulation;
  if(!m) return study;
  const entry=m.entry;
  const fallback=m.previous;
  return {...study,modulation:undefined,
    morph:m.riffGrid ? undefined : study.morph,
    reference:entry ? {...entry.reference,bpm:study.reference.bpm,subdivision:m.riffGrid?.subdivision ?? entry.reference.subdivision} : {...study.reference,clockScale:fallback?.clockScale},
    showReferenceRing:entry?.showReferenceRing ?? fallback?.showReferenceRing ?? true,
    referenceSoundEnabled:entry?.referenceSoundEnabled ?? fallback?.referenceSoundEnabled ?? true,
    backbeatSoundEnabled:entry?.backbeatSoundEnabled ?? fallback?.backbeatSoundEnabled ?? false,
  };
}


/** Restore the session's starting pulse and riff spacing, while staying in Modulate. */
export function resetModulation(study: RiffCycleStudy): RiffCycleStudy {
  const m = study.modulation;
  if (!m?.entry) return study;
  const entry = m.entry;
  const original = { ...study, riff: entry.riff ?? study.riff, reference: { ...entry.reference }, modulation: undefined,
    showReferenceRing: entry.showReferenceRing, referenceSoundEnabled: entry.referenceSoundEnabled,
    backbeatSoundEnabled: entry.backbeatSoundEnabled };
  const initial = entry.initialSpan;
  const restored = chooseModulationSpan(original,
    Math.min(initial?.start ?? 0, study.riff.stepCount - 1),
    Math.min(initial?.end ?? 3, study.riff.stepCount - 1), initial?.beatValue ?? 4);
  if (!restored.modulation) return study;
  return { ...restored, modulation: { ...restored.modulation, entry, nextModulations: m.nextModulations, transitionRows: m.transitionRows, transitionFit: m.transitionFit, transitionRepetitions: m.transitionRepetitions,
    resetVersion: (m.resetVersion ?? 0) + 1, direction: (m.direction ?? 0) + 1 } };
}

export function modulationBeatCaption(study: RiffCycleStudy): string {
  const m = study.modulation;
  if (!m) return '';
  const subdivision = m.groupingSubdivision ?? study.reference.subdivision;
  const duration = m.pulseSteps * 4 / m.beatValue;
  const count = Number((duration / (modulationRelationship(study).sourceSteps * 4 / subdivision)).toFixed(2));
  return `${count} ${modulationNoteName(subdivision, count)} = new pulse`;
}


export function modulationNoteName(subdivision: number, count: number, compact = false): string {
  const names: Record<number, string> = { 4:'quarter',8:'eighth',12:'eighth-note triplet',16:'sixteenth',20:'quintuplet',32:'thirty-second' };
  const name = names[subdivision] ?? 'subdivision';
  if (subdivision === 12 || subdivision === 20) return `${name}${count === 1 ? '' : 's'}`;
  return compact ? `${name}${count === 1 ? '' : 's'}` : `${name} ${count === 1 ? 'note' : 'notes'}`;
}

/** The note-value equation keeps the pre-adoption unit, even after its pulse is adopted. */
export function modulationNoteEquation(study: RiffCycleStudy): string {
  const m = study.modulation;
  if (!m) return '';
  const subdivision = m.groupingSubdivision ?? study.reference.subdivision;
  const duration = m.pulseSteps * 4 / m.beatValue;
  const count = Number((duration / (modulationRelationship(study).sourceSteps * 4 / subdivision)).toFixed(2));
  const target = m.beatValue === 2 ? 'half' : m.beatValue === 8 ? 'eighth' : 'quarter';
  return `${count} ${modulationNoteName(subdivision,count,true)} = ${m.beatValue === 4 ? 'New Tempo' : `1 ${target}`}`;
}

export function modulationSharedGridCaption(study: RiffCycleStudy): string {
  return `Shared grid: ${modulationRelationship(study).gridCount} subdivisions connecting both pulses`;
}


/** Earlier note-value choices become the fixed quarter-note beat workflow. */
export function normalizeModulationBeat(study: RiffCycleStudy): RiffCycleStudy {
  const m = study.modulation;
  if (!m || (m.beatValue === 4 && (!m.entry?.initialSpan || m.entry.initialSpan.beatValue === 4))) return study;
  return { ...study, modulation: { ...m, beatValue: 4,
    // An adopted pulse already defines quarter-note BPM; preserve its exact timing.
    pulseSteps: m.adopted ? m.pulseSteps : m.pulseSteps * 4 / m.beatValue,
    entry: m.entry ? { ...m.entry, initialSpan: m.entry.initialSpan ? { ...m.entry.initialSpan, beatValue: 4 } : undefined } : undefined,
  } };
}

/** A stage cannot inherit a glowing note from before its own downbeat. */
export function modulationPulseBloom(study: RiffCycleStudy, progress: number, firstHit: number): number {
  const m = study.modulation;
  if (!m || !study.playing) return 0;
  const cycle = modulationRelationship(study).cycleSteps;
  const local = transformationProgress(study, progress);
  const last = firstHit + Math.floor((local - firstHit) / cycle) * cycle;
  if (last < 0 || last + (m.transitionOrigin ?? 0) < (m.stageStart ?? 0) - 1e-8) return 0;
  return impactRemaining((local - last) / getReferenceStepsPerSecond(study.reference) * 1000, REFERENCE_BEAT_FLASH_DURATION);
}

/** Sequence impacts peak on the beat, rather than fading in after it. */
export function modulationImpactIntensity(study: RiffCycleStudy, remaining: number): number {
  return study.modulation?.stageStart !== undefined ? Math.max(0, Math.min(1, remaining)) ** 2 : getVoiceImpactIntensity(remaining);
}

/** Do not recreate a release for a note that passed while subdivisions were off. */
export function modulationSubdivisionBloom(study: RiffCycleStudy, progress: number, phase: number): number {
  if (!study.pulseLayerVisible) return 0;
  return modulationPulseBloom(study, progress, phase * modulationRelationship(study).cycleSteps);
}

/** Subdivision clicks follow the active pulse's existing shared tactus grid. */
export function modulationSubdivisionEvents(study: RiffCycleStudy, after: number, through: number): number[] {
  const m=study.modulation;
  if (!m || !study.pulseLayerVisible || !study.subdivisionSoundEnabled) return [];
  const relation=modulationRelationship(study);
  const origin=0;
  const interval=relation.gridUnit;
  return transformationEvents(study,after,through,interval,[origin]).map(event=>event.time);
}

/** Connections are meaningful only when whole riff loops close at the shared cycle. */
export function canConnectModulationGrids(study: RiffCycleStudy): boolean {
  const m=study.modulation;
  if (!m || m.hideRiff) return false;
  const period=riffPeriod(study), cycle=modulationRelationship(study).cycleSteps;
  const loops=cycle/period;
  const origin=m.riffGrid?.origin ?? 0;
  return Number.isFinite(loops) && loops>=1 && Math.abs(loops-Math.round(loops))<1e-8
    && Math.abs(origin/period-Math.round(origin/period))<1e-8;
}
