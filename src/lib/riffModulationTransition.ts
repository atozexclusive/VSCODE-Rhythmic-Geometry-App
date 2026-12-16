import { RIFF_MAX_STEP_COUNT, type RiffCycleStudy } from './riffCycleStudy';
import { modulationRiffSubdivisions, chooseModulationSteps, chooseModulationSubdivision, modulationGroupingCount, implyModulation, establishModulationTempo, canAdoptModulation, modulationRelationship } from './riffModulation';

export const pulses = ['Main', 'Overlap', 'Imply', 'Adopt'] as const;
export type TransitionRow = { pulse: typeof pulses[number]; subs: boolean; cycles: number };
export type TransitionGroup = { count: number; subdivision: number; fit: number; rows: TransitionRow[] };

export function firstTransitionGroup(study: RiffCycleStudy, fit: number): TransitionGroup {
  return { count: modulationGroupingCount(study), subdivision: study.modulation?.groupingSubdivision ?? study.reference.subdivision,
    fit, rows: transitionRows(study.modulation) };
}

export function configureGroup(study: RiffCycleStudy, group: TransitionGroup) {
  const proposal = chooseModulationSteps(chooseModulationSubdivision(study, group.subdivision), group.count);
  return { ...proposal, modulation: { ...proposal.modulation!, transitionRows: group.rows, transitionFit: group.fit } };
}

export const MAX_STAGES = 32;

export function transitionRows(m?: RiffCycleStudy['modulation']): TransitionRow[] {
  const rows = m?.transitionRows;
  if (Array.isArray(rows) && rows.length && rows.every(row => row && pulses.includes(row.pulse)
    && typeof row.subs === 'boolean' && Number.isFinite(row.cycles))) {
    return rows.slice(0, MAX_STAGES).map(row => ({ ...row, cycles: Math.max(1, Math.min(32, Math.round(row.cycles))) }));
  }
  const counts = modulationTransitionRepetitions(m?.transitionRepetitions);
  return (['Main','Main','Overlap','Imply','Imply','Adopt','Adopt'] as const).map((pulse,i) =>
    ({ pulse, subs: [1,2,3,6].includes(i), cycles: counts[i] }));
}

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
function buildGroup(study: RiffCycleStudy, subdivision: number, offset: number, repeatCounts?: readonly number[]) {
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
  const rows = transitionRows(repeatCounts ? { ...m, transitionRows: undefined, transitionRepetitions: [...repeatCounts] } : m);
  const repetitions = rows.map(row => row.cycles);
  const both: RiffCycleStudy = { ...original, modulation: { ...original.modulation!, preview: true } };
  const implied = implyModulation(original);
  const configured = {...implied,modulation:{...implied.modulation!,riffGrid:{subdivision:subdivision as 4|8|12|16|20|32,stepSteps:modulationRelationship(original).sourceSteps*4/subdivision,origin:0}}};
  if (![4,8,12,16,20,32].includes(subdivision)) return null;
  const fitted = establishModulationTempo(configured);
  if (!fitted.modulation?.riffGrid) return null;
  const stageSteps = modulationRelationship(original).cycleSteps * 2;
  const templates = { Main: original, Overlap: both, Imply: implied, Adopt: fitted };
  const stageBoundaries = [offset];
  let origin = offset;
  let subdivisionStart = offset;
  const stages = rows.map(({ pulse, subs, cycles }, index) => {
    const start = stageBoundaries[index];
    const previousRow = rows[index - 1];
    // A tempo change needs a new downbeat. Other rows share the running riff clock.
    if (previousRow && (previousRow.pulse === 'Adopt') !== (pulse === 'Adopt')) origin = start;
    if (subs && !previousRow?.subs) subdivisionStart = start;
    const template = templates[pulse];
    const stage = preserveTransitionRiffSettings({
      ...template, pulseLayerVisible: subs, subdivisionSoundEnabled: subs,
      modulation: { ...template.modulation!, transitionOrigin: origin, stageStart: start,
        subdivisionStart: subs ? subdivisionStart : undefined },
    }, study);
    stageBoundaries.push(start + modulationRelationship(stage).cycleSteps * cycles);
    return stage;
  });
  const last = stages[stages.length - 1];
  return {
    original, rows, stages, stageSteps, stageBoundaries, repetitions,
    result: preserveTransitionRiffSettings({ ...last, playing: false,
      modulation: { ...last.modulation!, transitionOrigin: undefined, subdivisionStart: undefined, stageStart: undefined },
      riff: { ...last.riff, resetMode: study.riff.resetMode } }, study),
  };
}

/** Each group starts on the previous final pulse, in the same source-clock units. */
export function createModulationTransition(study: RiffCycleStudy, subdivision = study.modulation?.transitionFit ?? 16, repeatCounts?: readonly number[]) {
  const plan = buildGroup(study, subdivision, 0, repeatCounts);
  if (!plan) return null;
  const groups = [plan.original];
  for (const group of study.modulation?.nextModulations ?? []) {
    const source = configureGroup(plan.result, group);
    const offset = plan.stageBoundaries[plan.stages.length];
    const next = buildGroup(source, group.fit, offset);
    if (!next) return null;
    groups.push(next.original);
    plan.rows.push(...next.rows);
    plan.stages.push(...next.stages);
    plan.repetitions.push(...next.repetitions);
    plan.stageBoundaries.push(...next.stageBoundaries.slice(1));
    plan.result = next.result;
  }
  // Keep commits the ending pulse without replacing the first group's saved arrangement.
  if (groups.length > 1 && plan.result.modulation) {
    plan.result.modulation.transitionRows = study.modulation?.transitionRows;
    plan.result.modulation.transitionFit = study.modulation?.transitionFit;
  }
  return { ...plan, groups };
}

export function modulationTransitionStage(progress: number, boundaries: readonly number[]) {
  return Math.min(boundaries.length - 1, Math.max(0, boundaries.filter(boundary => progress >= boundary).length - 1));
}

export const transitionPresets = {
  Learn: transitionRows(),
  Quick: transitionRows().filter((_,i) => [1,2,3,5].includes(i)),
  Direct: transitionRows().filter((_,i) => [0,5].includes(i)),
  Implied: transitionRows().filter((_,i) => [1,2,3,4].includes(i)).map((row,i) =>
    i === 3 ? { ...row, pulse:'Main' as const } : row),
};

// Only offer exact returns using a whole number of supported subdivisions.
export function returnRelationship(from: number, to: number, preferred: number) {
  if (Math.abs(from - to) < 1e-7) return;
  for (const subdivision of [preferred, ...modulationRiffSubdivisions.map(s => s.value)]) {
    const steps = from * subdivision / (4 * to);
    const count = Math.round(steps);
    if (count >= 1 && count <= RIFF_MAX_STEP_COUNT && Math.abs(count - steps) < 1e-7)
      return { count, subdivision };
  }
}

export function tempoJourney(stages: RiffCycleStudy[], initial: number) {
  const stops = [{ bpm: initial, stage: -1 }];
  stages.forEach(({reference}, stage) => {
    if (Math.abs(reference.bpm - stops[stops.length - 1].bpm) > 1e-7)
      stops.push({ bpm: reference.bpm, stage });
  });
  return stops;
}
