import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRiffCycleStudy} from '../src/lib/riffCycleStudy.ts';
import {enterRiffMorph} from '../src/lib/riffMorph.ts';
import {chooseModulationSteps,adoptModulation,modulationBpm,resetModulation} from '../src/lib/riffModulation.ts';
import {randomizeRiffMode} from '../src/lib/riffModeRandom.ts';
const rng=()=>.3;
test('Morph remix preserves anchors; Random+ builds runnable related blocks',()=>{
 const base=enterRiffMorph(createRiffCycleStudy());
 const remix=randomizeRiffMode(base,'remix',rng);
 assert.deepEqual(remix.morph!.anchors,base.morph!.anchors);
 assert.deepEqual(remix.morph!.positions.filter((_,i)=>remix.riff.accents[i]),base.morph!.anchors);
 const plus=randomizeRiffMode(base,'random-plus',rng);
 assert.equal(plus.morph!.auto!.blocks!.length,3);
 assert.equal(plus.morph!.auto!.enabled,true);
 assert.ok(randomizeRiffMode(base,'random',rng).morph);
});
test('Modulate random suggestions are playable and remix preserves the pulse pair',()=>{
 const base=chooseModulationSteps(createRiffCycleStudy(),3);
 for(const action of ['random','random-plus'] as const){
  const next=randomizeRiffMode(adoptModulation(base),action,rng);
  assert.ok(next.modulation);assert.equal(next.modulation!.adopted,false);
  assert.ok(modulationBpm(next)>=45 && modulationBpm(next)<=320);
 }
 const remix=randomizeRiffMode(base,'remix',rng);
 assert.equal(remix.modulation!.pulseSteps,base.modulation!.pulseSteps);
 assert.equal(remix.reference,base.reference);
 assert.deepEqual(resetModulation(remix).riff,base.riff);
});
test('normal riff is untouched by mode helper',()=>{const base=createRiffCycleStudy();assert.equal(randomizeRiffMode(base,'random',rng),base);});
