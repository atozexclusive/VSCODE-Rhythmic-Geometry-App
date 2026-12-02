import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RIFF_MORPH_PRESETS,createRiffCycleStudy} from '../src/lib/riffCycleStudy.ts';
import {applyMorphBlock,morphGroupCounts,morphBlockEntryAt,riffMorphEvents} from '../src/lib/riffMorph.ts';
import {getRiffSceneCategory} from '../src/lib/sceneCategories.ts';
for(const preset of RIFF_MORPH_PRESETS)test(preset.name,()=>{
 const study=createRiffCycleStudy(JSON.parse(JSON.stringify(preset.study)));
 assert.equal(getRiffSceneCategory(preset),'morph');
 assert.equal(study.playing,false);assert.equal(study.riff.resetMode,'free');
 const m=study.morph!,auto=m.auto!;
 assert.equal(auto.enabled,true);
 const loops=auto.order!.reduce((sum,e)=>sum+e.repeats,0);
 for(let cycle=0;cycle<loops*2;cycle++){
  const entry=auto.order![morphBlockEntryAt(auto.order!,cycle)];
  const block=auto.blocks!.find(b=>b.id===entry.blockId)!;
  const next=applyMorphBlock(study,block.groups);
  assert.deepEqual(morphGroupCounts(next),block.groups);
  assert.equal(next.riff.stepCount,block.groups.reduce((a,b)=>a+b,0));
  assert.deepEqual(next.morph!.positions.filter((_,i)=>next.riff.accents[i]),m.anchors);
  const events=riffMorphEvents(next,-1e-6,m.original.stepCount-1e-6);
  assert.equal(events.length,next.riff.stepCount);
 }
});
test('verified Kepler endpoints sum to eleven/fifteen and thirty-one/twenty-two',()=>{
 const totals=RIFF_MORPH_PRESETS.slice(0,2).map(p=>p.study.morph!.auto!.blocks!.map(b=>b.groups.reduce((a,n)=>a+n,0)));
 assert.deepEqual(totals,[[11,15],[31,22]]);
});
