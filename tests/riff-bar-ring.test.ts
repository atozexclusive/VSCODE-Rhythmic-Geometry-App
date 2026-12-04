import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRiffCycleStudy,getReferenceStepsPerBar} from '../src/lib/riffCycleStudy.ts';
import {riffBarRingProgress} from '../src/lib/riffBarRing.ts';
test('four restart bars form four segments and wrap on the restart',()=>{
 const base=createRiffCycleStudy();const study={...base,riff:{...base.riff,resetMode:'custom-cycle' as const,resetBars:4}};
 const steps=getReferenceStepsPerBar(study.reference);
 assert.equal(study.showBarProgressRing,false);
 assert.deepEqual(riffBarRingProgress(study,0).segments,[{start:0,end:.25},{start:.25,end:.5},{start:.5,end:.75},{start:.75,end:1}]);
 assert.equal(riffBarRingProgress(study,steps*2.5).bar,2);
 assert.equal(riffBarRingProgress(study,steps*2.5).phase,2.5);
 assert.equal(riffBarRingProgress(study,steps*4).bar,0);
 assert.equal(riffBarRingProgress({...study,riff:{...study.riff,stepCount:11}},steps*2.5).phase,2.5);
});
test('Free shows a single bar without inventing a restart cycle',()=>{
 const base=createRiffCycleStudy();const study={...base,riff:{...base.riff,resetMode:'free' as const}};
 assert.equal(riffBarRingProgress(study,getReferenceStepsPerBar(study.reference)*3.5).phase,.5);
 assert.equal(riffBarRingProgress(study,0).segments.length,1);
});
