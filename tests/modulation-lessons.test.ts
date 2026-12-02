import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RIFF_MODULATION_PRESETS,createRiffCycleStudy} from '../src/lib/riffCycleStudy.ts';
import {MODULATION_LESSONS} from '../src/lib/modulationLessons.ts';
import {modulationBpm,adoptModulation,canAdoptModulation,modulationRelationship,modulationClickEvents} from '../src/lib/riffModulation.ts';
import {createModulationTransition} from '../src/lib/riffModulationTransition.ts';
for (const [index,preset] of RIFF_MODULATION_PRESETS.entries()) test(preset.name,()=>{
 const study=createRiffCycleStudy(JSON.parse(JSON.stringify(preset.study)));
 assert.ok(canAdoptModulation(study));
 assert.equal(study.riff.resetMode,'free');
 assert.ok(Math.abs(modulationBpm(study)-MODULATION_LESSONS[index].target)<1e-8);
 assert.ok(Number.isInteger(study.modulation!.pulseSteps));
 const r=modulationRelationship(study);
 assert.ok(r.gridCount<=96);
 const preview={...study,modulation:{...study.modulation!,preview:true}};
 const events=modulationClickEvents(preview,-1e-8,r.cycleSteps);
 assert.ok(events.some(e=>e.role==='source'));assert.ok(events.some(e=>e.role==='new'));
 const adopted=adoptModulation(study);
 assert.equal(adopted.riff.stepCount,study.riff.stepCount);
 assert.equal(adopted.modulation!.riffGrid!.subdivision,16);
 assert.ok(createModulationTransition(study,8));
 if(preset.sceneCategory!=='experiments')assert.ok(preset.source?.url.startsWith('https://'));
});

test('grid connections require whole aligned riff loops and a visible riff',async()=>{
 const {canConnectModulationGrids}=await import('../src/lib/riffModulation.ts');
 const study=RIFF_MODULATION_PRESETS.find(p=>p.id==='modulation-carter-canaries')!.study;
 assert.equal(canConnectModulationGrids(study),true);
 assert.equal(canConnectModulationGrids({...study,riff:{...study.riff,stepCount:7}}),false);
 assert.equal(canConnectModulationGrids({...study,modulation:{...study.modulation!,hideRiff:true}}),false);
});
