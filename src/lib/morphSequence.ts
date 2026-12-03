import { transformedRiffEvents } from './riffTransformTiming';
import type { RiffCycleStudy } from './riffCycleStudy';
import { applyMorphBlock, morphBlockEntryAt } from './riffMorph';
import { getReferenceStepsPerSecond } from './riffCycleStudy';

export function morphSequenceLoops(study: RiffCycleStudy): number {
  const auto = study.morph?.auto;
  if (!auto?.enabled || !auto.blocks?.length || !auto.order?.length) return 0;
  return auto.order.reduce((total, entry) => total + Math.max(1, entry.repeats), 0);
}

export function morphSequenceStudyAt(study: RiffCycleStudy, progress: number): RiffCycleStudy {
  if (!morphSequenceLoops(study)) return study;
  const m = study.morph!;
  const auto = m.auto!;
  const entry = morphBlockEntryAt(auto.order!, Math.floor(Math.max(0, progress) / m.original.stepCount));
  const block = auto.blocks!.find(cell => cell.id === auto.order![entry].blockId);
  if (!block) return study;
  const next = applyMorphBlock(study, block.groups);
  return { ...next, morph: { ...next.morph!, auto: { ...auto, activeEntry: entry } } };
}

export function morphSequenceDuration(study: RiffCycleStudy): number {
  const loops = morphSequenceLoops(study);
  if (!loops) return 0;
  const rate = getReferenceStepsPerSecond({ ...study.morph!.reference, bpm: study.reference.bpm, clockScale: study.reference.clockScale });
  return loops * study.morph!.original.stepCount / rate;
}

/** One pass, with each boundary hit owned by the incoming cell. */
export function morphSequenceEvents(study: RiffCycleStudy, through: number) {
  const loops = morphSequenceLoops(study);
  if (!loops) return transformedRiffEvents(study, -1e-6, through);
  return Array.from({ length: loops }, (_, loop) => {
    const start = loop * study.morph!.original.stepCount;
    const end = Math.min(through, start + study.morph!.original.stepCount);
    return transformedRiffEvents(morphSequenceStudyAt(study, start), start - 1e-6, end - 1e-6);
  }).flat();
}
