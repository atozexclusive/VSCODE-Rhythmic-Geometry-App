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
