import type { RiffCycleStudy } from './riffCycleStudy';
import { applyMorphBlock, morphGroupCounts } from './riffMorph';

export type MorphCell = { groups: number[]; repeats: number };
export const cellNotes = (groups: number[]) => groups.reduce((sum,n) => sum+n,0);
export const validGroups = (groups: number[]) => groups.every(n => Number.isInteger(n) && n > 0)
  && cellNotes(groups) >= 3 && cellNotes(groups) <= 96;

export function morphCells(study: RiffCycleStudy): MorphCell[] {
  const auto = study.morph?.auto;
  const rows = auto?.order?.flatMap(entry => {
    const block = auto.blocks?.find(b => b.id === entry.blockId);
    return block ? [{groups:[...block.groups], repeats:entry.repeats}] : [];
  });
  return rows?.length ? rows : [{groups:morphGroupCounts(study), repeats:2}];
}

// Keep the playback/export format, giving every occurrence its own editable block.
export function arrangeMorph(study: RiffCycleStudy, rows: MorphCell[], enabled: boolean) {
  if (!study.morph || !rows.length) return study;
  const blocks = rows.map(({groups}, i) => ({id:String.fromCharCode(65+i), groups:[...groups]}));
  const order = rows.map(({repeats}, i) => ({blockId:blocks[i].id, repeats}));
  const base = enabled ? applyMorphBlock(study,rows[0].groups) : study;
  return {...base, morph:{...base.morph!, auto:{min:0,max:2,loops:1,blocks,order,enabled,activeEntry:0}}};
}

export const morphPresets = ['Expand','Contract','Pendulum','Custom'] as const;
export function morphPreset(original: number[], name: typeof morphPresets[number]): MorphCell[] {
  const direction = name === 'Contract' ? -1 : 1;
  const steps = [original];
  if (name !== 'Custom') {
    for (let i=1;i<=2;i++) {
      const next = original.map(n => n + direction*i);
      if (!validGroups(next)) break;
      steps.push(next);
    }
    if (name === 'Pendulum') steps.push(...steps.slice(0,-1).reverse());
  }
  return steps.map(groups => ({groups:[...groups],repeats:2}));
}

export function cellAction(groups:number[], previous:number[], original:number[]) {
  if (groups.every((n,i) => n === original[i])) return 'Original';
  const delta = groups[0]-previous[0];
  if (!groups.every((n,i) => n-previous[i] === delta)) return 'Custom';
  return delta === 0 ? 'Repeat' : delta > 0 ? 'Expand' : 'Contract';
}
