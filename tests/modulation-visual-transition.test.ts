import { modulationExportLayout } from '../src/lib/modulationExportLayout.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRiffCycleStudy } from '../src/lib/riffCycleStudy.ts';
import { chooseModulationSteps, modulationRelationship, modulationPulseBloom, modulationSubdivisionBloom, modulationImpactIntensity } from '../src/lib/riffModulation.ts';
import { createModulationTransition, modulationTransitionStage } from '../src/lib/riffModulationTransition.ts';
import { fitModulationSequence, modulationExportStudyAt } from '../src/lib/modulationSequenceExport.ts';
import { drawRiffModulationGeometry } from '../src/lib/riffModulationCanvas.ts';

function plan() {
  const base = createRiffCycleStudy();
  const proposal = chooseModulationSteps({ ...base, riffSequenceEnabled: false, landingEditEnabled: false, overlay: { ...base.overlay, enabled: false } }, 3);
  return createModulationTransition({ ...proposal, showPhraseGroupings: false, modulation: { ...proposal.modulation!, hideRiff: true } })!;
}

function recordingContext() {
  const arcs: number[][] = [];
  const target = { arc: (...args: number[]) => arcs.push(args) };
  const ctx = new Proxy(target, { get: (object, key) => Reflect.get(object, key) ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
  return { ctx, arcs };
}

const metrics = { circleCenterX: 250, circleCenterY: 250, outerRadius: 200, innerRadius: 80 };

test('every incoming stage excludes old pulse and subdivision releases, even when subdivisions stay on', () => {
  const transition = plan();
  for (let i = 0; i < transition.stages.length; i++) {
    const stage = transition.stages[i], start = transition.stageBoundaries[i];
    const relation = modulationRelationship(stage);
    assert.equal(stage.modulation!.stageStart, start);
    assert.equal(modulationPulseBloom(stage, start, 0), 1);
    assert.equal(modulationImpactIntensity(stage, 1), 1);
    for (let node = 1; node < relation.gridCount; node++) {
      const phase = node / relation.gridCount;
      assert.equal(modulationSubdivisionBloom(stage, start, phase), 0, `stage ${i}, subdivision ${node}`);
      assert.equal(modulationPulseBloom(stage, start, phase * relation.cycleSteps), 0);
    }
    const { ctx, arcs } = recordingContext();
    drawRiffModulationGeometry(ctx, stage, start, metrics, 1, true, start, [], false);
    const glows = arcs.filter(([, , radius]) => radius > 4.1 && radius < 30);
    assert.ok(glows.length > 0, `stage ${i} lights its downbeat immediately`);
    assert.ok(glows.every(([x, y]) => Math.abs(x - metrics.circleCenterX) < 1e-7 && y < metrics.circleCenterY), `stage ${i} has no glow on the preceding node`);
  }
});

test('stage selection never switches ahead of the actual boundary', () => {
  const transition = plan(), sequence = fitModulationSequence(transition);
  for (let i = 1; i < transition.stages.length; i++) {
    const start = transition.stageBoundaries[i];
    assert.equal(modulationTransitionStage(start - 1e-9, transition.stageBoundaries), i - 1);
    assert.equal(modulationExportStudyAt(sequence, start - 1e-9), transition.stages[i - 1]);
    assert.equal(modulationTransitionStage(start, transition.stageBoundaries), i);
    assert.equal(modulationExportStudyAt(sequence, start), transition.stages[i]);
  }
});

test('sequence drawing does not depend on prior stage caches or wall-clock easing', () => {
  const transition = plan();
  const history = recordingContext();
  for (let i = 0; i < transition.stages.length; i++) {
    const stage = transition.stages[i], progress = transition.stageBoundaries[i] + .01;
    history.arcs.length = 0;
    drawRiffModulationGeometry(history.ctx, stage, progress, metrics, 1, true, progress, [], false);
    const fresh = recordingContext();
    drawRiffModulationGeometry(fresh.ctx, stage, progress, metrics, 1, true, progress, [], false);
    assert.deepEqual(history.arcs, fresh.arcs, `stage ${i} draws the same geometry without prior visual state`);
    const exported = recordingContext();
    drawRiffModulationGeometry(exported.ctx, stage, progress, metrics, 1, false, progress, [], false);
    assert.deepEqual(exported.arcs, fresh.arcs, `stage ${i} export and live glows share the same clock`);
  }
});


test('Modulate export fills each aspect with readable labels and room for captions',()=>{
 for(const [width,height] of [[1920,1080],[1080,1920],[1080,1080]]) {
  for(const captions of [false,true]) {
   const {scale,labelScale,metrics}=modulationExportLayout(width,height,captions);
   const radius=metrics.outerRadius*.94*scale;
   assert.ok(radius*2>=Math.min(width,height)*.74,'shape uses most of the short dimension');
   const cx=metrics.circleCenterX*scale,cy=metrics.circleCenterY*scale;
   assert.ok(cx-radius-20*scale>=0);
   assert.ok(cx+radius+20*scale<=width);
   assert.ok(cy-radius-20*scale>=0);
   assert.ok(cy+radius+20*scale<=height);
   assert.ok(9*labelScale*scale>=28,'beat labels stay legible at 1080px');
   if(captions)assert.ok((metrics.circleCenterY+metrics.outerRadius+64)*scale<=height);
  }
 }
});

test('ordinary Modulate video export animates subdivisions without a transition sequence',()=>{
 const transition=plan();
 const source=transition.stages[1];
 const study={...source,modulation:{...source.modulation!,stageStart:undefined,transitionOrigin:undefined,subdivisionStart:undefined}};
 const relation=modulationRelationship(study),progress=relation.gridUnit+.01;
 const enabled=recordingContext();
 drawRiffModulationGeometry(enabled.ctx,study,progress,metrics,1,false,progress,undefined,false,{clockBased:true,labelScale:1.2});
 const disabled=recordingContext();
 drawRiffModulationGeometry(disabled.ctx,{...study,pulseLayerVisible:false},progress,metrics,1,false,progress,undefined,false,{clockBased:true,labelScale:1.2});
 assert.ok(enabled.arcs.length>disabled.arcs.length,'recording clock draws subdivision impacts outside sequence mode');
 const later=recordingContext();
 drawRiffModulationGeometry(later.ctx,study,progress+relation.gridUnit,metrics,1,false,progress+relation.gridUnit,undefined,false,{clockBased:true,labelScale:1.2});
 assert.notDeepEqual(enabled.arcs,later.arcs,'subdivision glow advances through export frames');
});

test('primary beat labels stay fully lit and are painted after the impact layer',()=>{
 const transition=plan(),study=transition.stages[1],relation=modulationRelationship(study);
 for(const offset of [0,.02,relation.sourceSteps,relation.sourceSteps*2]) {
  const events:Array<{kind:string;text?:string;alpha?:number;shadow?:number;color?:unknown}>=[];
  const state:Record<string,unknown>={};
  const ctx=new Proxy(state,{
   get:(object,key)=>key==='arc'?()=>events.push({kind:'impact'}):key==='fillText'?(text:string)=>events.push({kind:'label',text,alpha:Number(object.globalAlpha),shadow:Number(object.shadowBlur),color:object.fillStyle}):Reflect.get(object,key)??(()=>{}),
  }) as unknown as CanvasRenderingContext2D;
  const progress=transition.stageBoundaries[1]+offset;
  drawRiffModulationGeometry(ctx,study,progress,metrics,1,false,progress,undefined,false,{clockBased:true,labelScale:1.2});
  const primary=events.filter(e=>e.kind==='label'&&e.color==='#cbd5e1');
  assert.deepEqual(primary.map(e=>e.text),['1','2','3']);
  assert.ok(primary.every(e=>e.alpha===1&&e.shadow===0));
  assert.ok(events.findIndex(e=>e.kind==='label')>events.map(e=>e.kind).lastIndexOf('impact'));
 }
});
