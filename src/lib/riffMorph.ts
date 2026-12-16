import { transformedRiffEvents } from './riffTransformTiming';
import type { RiffCycleStudy, RiffPhrase } from './riffCycleStudy';

export interface RiffMorphState {
  original: RiffPhrase;
  entryRiff?: RiffPhrase;
  reference: RiffCycleStudy['reference'];
  settings: Pick<RiffCycleStudy, 'showReferenceRing' | 'referenceSoundEnabled' | 'backbeatSoundEnabled' | 'subdivisionSoundEnabled' | 'pulseLayerVisible' | 'pulseLayerEnabled' | 'viewMode' | 'showPhraseBounds' | 'showAlignmentMarkers' | 'showPhraseGroupings'>;
  anchors: number[];
  groups: number[];
  positions: number[];
  level: number;
  subdivisionsEnabled?: boolean;
  groupOffsets?: number[];
  auto?: { enabled: boolean; min: number; max: number; loops: number; sequence?: number[]; blocks?: MorphBlock[]; order?: MorphBlockEntry[]; activeEntry?: number; auditionEntry?: number };
}

export function startRiffMorph(study: RiffCycleStudy): RiffCycleStudy {
  if (study.morph || study.riffSequenceEnabled || study.landingEditEnabled || study.overlay.enabled) return study;
  const anchors = study.riff.accents.flatMap((accent, i) => accent && study.riff.activeSteps[i] ? [i] : []);
  if (anchors.length < 2) return study;
  const n = study.riff.stepCount;
  const groups = anchors.map((a, i) => ((anchors[(i + 1) % anchors.length] - a + n) % n) || n);
  const { showReferenceRing, referenceSoundEnabled, backbeatSoundEnabled, subdivisionSoundEnabled, pulseLayerVisible, pulseLayerEnabled, viewMode, showPhraseBounds, showAlignmentMarkers, showPhraseGroupings } = study;
  const activeRiff = { ...study.riff, activeSteps: Array(n).fill(true), accents: [...study.riff.accents] };
  return { ...study, reference:{...study.reference,bpm:Math.max(30,Math.min(300,study.reference.bpm))}, riff: activeRiff, morph: {
    original: { ...activeRiff, activeSteps: [...activeRiff.activeSteps], accents: [...activeRiff.accents] },
    entryRiff: study.riff.activeSteps.some(on => !on) ? { ...study.riff, activeSteps: [...study.riff.activeSteps], accents: [...study.riff.accents] } : undefined,
    settings: { showReferenceRing, referenceSoundEnabled, backbeatSoundEnabled, subdivisionSoundEnabled, pulseLayerVisible, pulseLayerEnabled, viewMode, showPhraseBounds, showAlignmentMarkers, showPhraseGroupings },
    reference: { ...study.reference }, anchors, groups, positions: Array.from({ length: n }, (_, i) => i), level: 0, subdivisionsEnabled: true,
  }, showReferenceRing: false, referenceSoundEnabled: false, backbeatSoundEnabled: false,
    subdivisionSoundEnabled: false, pulseLayerVisible: false, pulseLayerEnabled: false,
    showPhraseBounds: false, showAlignmentMarkers: false, showPhraseGroupings: true, viewMode: 'circular' };
}

/** Enter directly, using current accents or a same-length starting grouping. */
export function enterRiffMorph(study: RiffCycleStudy): RiffCycleStudy {
  if (study.morph || study.riffSequenceEnabled || study.landingEditEnabled || study.overlay.enabled) return study;
  const existing = startRiffMorph(study);
  if (existing.morph) return existing;
  const n = study.riff.stepCount;
  if (n < 3) return study;
  const gap = Math.floor(n / 3);
  const anchors = [0, gap, gap * 2];
  const seeded = startRiffMorph({ ...study, riff: { ...study.riff,
    accents: Array.from({ length: n }, (_,i) => anchors.includes(i)),
    activeSteps: study.riff.activeSteps.map((active,i) => active || anchors.includes(i)),
  } });
  return seeded.morph ? { ...seeded, morph: { ...seeded.morph,
    entryRiff: { ...study.riff, activeSteps: [...study.riff.activeSteps], accents: [...study.riff.accents] },
  } } : study;
}

export function stopRiffMorph(study: RiffCycleStudy): RiffCycleStudy {
  if (!study.morph) return study;
  const { morph, ...rest } = study;
  return { ...rest, ...morph.settings, ...(study.modulation?.adopted ? { showReferenceRing: false, referenceSoundEnabled: false, backbeatSoundEnabled: false } : {}), riff: { ...(morph.entryRiff ?? morph.original), color: study.riff.color, pitchHz: study.riff.pitchHz, gain: study.riff.gain, soundEnabled: study.riff.soundEnabled } };
}

export function setRiffMorphLevel(study: RiffCycleStudy, requested: number): RiffCycleStudy {
  const m = study.morph;
  if (!m || !Number.isFinite(requested)) return study;
  const baseCounts=m.groups.map((n,i)=>n+(m.groupOffsets?.[i] ?? 0));
  const baseTotal=baseCounts.reduce((a,b)=>a+b,0);
  const lower = Math.max(1 - Math.min(...baseCounts), Math.ceil((3 - baseTotal) / m.groups.length));
  const upper = Math.floor((96 - baseTotal) / m.groups.length);
  const level = Math.max(lower, Math.min(upper, Math.round(requested)));
  if (level === m.level && level !== 0 && !m.groupOffsets) return study;
  if (level === 0 && !m.groupOffsets) return { ...study, riff: { ...study.riff, stepCount: m.original.stepCount, activeSteps: [...m.original.activeSteps], accents: [...m.original.accents] }, morph: { ...m, level, subdivisionsEnabled: undefined, positions: Array.from({ length: m.original.stepCount }, (_, i) => i) } };
  const events = m.groups.flatMap((gap, group) => Array.from({ length: Math.max(1,gap + level + (m.groupOffsets?.[group] ?? 0)) }, (_, j) => ({
    position: (m.anchors[group] + gap * j / Math.max(1,gap + level + (m.groupOffsets?.[group] ?? 0))) % m.original.stepCount,
    accented: j === 0,
  }))).sort((a, b) => a.position - b.position);
  return { ...study, riff: { ...study.riff, stepCount: events.length, activeSteps: events.map(e => {
      const previous = m.positions.findIndex(p => Math.abs(p - e.position) < 1e-8);
      return previous >= 0 ? study.riff.activeSteps[previous] : e.accented || m.subdivisionsEnabled !== false;
    }), accents: events.map(e => e.accented) },
    morph: { ...m, level, positions: events.map(e => e.position) } };
}

export function riffStepPosition(study: RiffCycleStudy, index: number): number {
  return study.morph ? study.morph.positions[index] / study.morph.original.stepCount : index / study.riff.stepCount;
}

/** Events in (after, through], measured in the original reference subdivision units. */
export function riffMorphEvents(study: RiffCycleStudy, after: number, through: number) {
  return study.morph ? transformedRiffEvents(study,after,through) : [];
}

export const RIFF_MORPH_GROUPINGS = [
  [2, 2, 3], [3, 3, 2], [2, 3, 2], [3, 3, 4],
  [3, 4, 2], [3, 3, 2, 2], [4, 4, 3],
] as const;

/** Choose a new starting rhythm using the existing subdivision unit. */
export function selectRiffMorphGrouping(study: RiffCycleStudy, groups: readonly number[]): RiffCycleStudy {
  const base = stopRiffMorph(study);
  const count = groups.reduce((a, b) => a + b, 0);
  if (groups.length < 2 || count < 3 || count > 96 || groups.some(n => !Number.isInteger(n) || n < 1)) return study;
  let offset = 0;
  const anchors = groups.map(n => { const start = offset; offset += n; return start; });
  const selected = startRiffMorph({ ...base, riff: { ...base.riff, stepCount: count,
    activeSteps: Array(count).fill(true), accents: Array.from({ length: count }, (_,i) => anchors.includes(i)) } });
  return study.morph ? { ...selected, showPhraseGroupings: study.showPhraseGroupings } : selected;
}

export function setRiffMorphSubdivisions(study: RiffCycleStudy, enabled: boolean): RiffCycleStudy {
  if (!study.morph) return study;
  return { ...study, morph: { ...study.morph, subdivisionsEnabled: enabled }, riff: { ...study.riff, activeSteps: study.riff.activeSteps.map((on, i) => study.riff.accents[i] ? on : enabled) } };
}


export function riffMorphCaption(study: RiffCycleStudy) {
  const m = study.morph;
  if (!m) return null;
  const current = morphGroupCounts(study).join(' - ');
  return { title: 'MORPH', detail: `${study.riff.stepCount} steps · Grouped as ${current}` };
}

export function morphGroupCounts(study: RiffCycleStudy): number[] {
 return study.morph?.groups.map((n,i)=>Math.max(1,n+study.morph!.level+(study.morph!.groupOffsets?.[i] ?? 0))) ?? [];
}
export function setMorphGroupCount(study: RiffCycleStudy,group:number,count:number): RiffCycleStudy {
 const m=study.morph;
 if(!m || !Number.isInteger(group) || group<0 || group>=m.groups.length || !Number.isInteger(count) || count<1) return study;
 const counts=morphGroupCounts(study);counts[group]=count;
 if(counts.reduce((a,b)=>a+b,0)>96 || counts.reduce((a,b)=>a+b,0)<3)return study;
 const offsets=m.groups.map((n,i)=>counts[i]-n-m.level);
 return setRiffMorphLevel({...study,morph:{...m,groupOffsets:offsets,auto:m.auto?{...m.auto,enabled:false}:undefined}},m.level);
}

export function morphAutomationLevel(completedLoops:number,min:number,max:number,loops:number):number {
 const low=Math.min(min,max),high=Math.max(min,max),width=high-low;
 const step=Math.floor(Math.max(0,completedLoops)/Math.max(1,loops));
 const phase=width ? step%(width*2):0;
 return low+(phase<=width?phase:width*2-phase);
}

export interface MorphBlock { id:string; groups:number[] }
export interface MorphBlockEntry { blockId:string; repeats:number }
export function morphBlockEntryAt(order:readonly MorphBlockEntry[],completedLoops:number):number {
 const total=order.reduce((n,e)=>n+Math.max(1,e.repeats),0);
 if(!total)return -1;
 let offset=((completedLoops%total)+total)%total;
 for(let i=0;i<order.length;i++){offset-=Math.max(1,order[i].repeats);if(offset<0)return i;}
 return 0;
}
export function applyMorphBlock(study:RiffCycleStudy,groups:readonly number[]):RiffCycleStudy {
 const m=study.morph;
 if(!m || groups.length!==m.groups.length || groups.some(n=>!Number.isInteger(n)||n<1) || groups.reduce((a,b)=>a+b,0)>96 || groups.reduce((a,b)=>a+b,0)<3)return study;
 return setRiffMorphLevel({...study,morph:{...m,groupOffsets:groups.map((n,i)=>n-m.groups[i]),level:0}},0);
}
