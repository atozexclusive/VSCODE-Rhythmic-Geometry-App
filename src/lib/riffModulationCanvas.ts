import { transformationProgress } from './riffTransformTiming';
import { getVoiceImpactIntensity, drawVoiceImpactBloom, REFERENCE_BEAT_FLASH_DURATION, riffAttackDuration, impactRemaining } from './riffImpact';
import type { RiffCycleStudy } from './riffCycleStudy';
import { getReferenceStepsPerSecond, getRiffPhrasePoints, getPhraseProgressAtReferenceProgress } from './riffCycleStudy';
import { modulationBpm, modulationRelationship, modulationShapeLayout, modulationPlaybackStage, modulationRiffBloom, modulationBeatCaption, modulationSharedGridCaption, modulationNoteName } from './riffModulation';

const TAU = Math.PI * 2;
const wrap = (n: number) => ((n % 1) + 1) % 1;
const CYAN = '#38bdf8';
const transitions = new WeakMap<CanvasRenderingContext2D, { target: number; from: number; at: number; direction: number }>();

/** Both regular polygons use one time window and one shared subdivision grid. */
export function drawRiffModulationGeometry(ctx: CanvasRenderingContext2D, study: RiffCycleStudy, progress: number,
  metrics: { circleCenterX: number; circleCenterY: number; outerRadius: number; innerRadius: number }, glow = 1, animate = true, riffProgress = progress, riffAttackUntil?: readonly number[], showCaptions = true) {
  const m = study.modulation;
  if (!m) return;
  const relation = modulationRelationship(study);
  progress = transformationProgress(study,progress);
  const { circleCenterX: cx, circleCenterY: cy, outerRadius } = metrics;
  const now = performance.now();
  const target = m.adopted ? 1 : 0;
  let transition = transitions.get(ctx);
  const interpolate = (t: NonNullable<typeof transition>) => {
    const u = Math.min(1, Math.max(0, (now - t.at) / 450));
    return t.from + (t.target - t.from) * u * u * (3 - 2 * u);
  };
  const direction=m.direction ?? 0;
  if (!transition || transition.direction!==direction) transition = { target, from: target, at: now, direction };
  else if (transition.target !== target) transition = { target, from: interpolate(transition), at: now, direction };
  transitions.set(ctx, transition);
  const layout = modulationShapeLayout(animate ? interpolate(transition) : target);
  const sourceRadius = outerRadius * layout.sourceRadius, newRadius = outerRadius * layout.newRadius;
  const point = (phase: number, radius: number) => ({ x: cx + Math.cos(phase * TAU - Math.PI / 2) * radius, y: cy + Math.sin(phase * TAU - Math.PI / 2) * radius });
  const dot = (phase: number, radius: number, size: number) => { const p = point(phase, radius); ctx.beginPath(); ctx.arc(p.x,p.y,size,0,TAU); ctx.fill(); };
  const stage = modulationPlaybackStage(study);
  const sourceLive = stage !== 'adopted' && study.playing;
  const newLive = stage !== 'original' && study.playing;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const gridStride = Math.max(1, Math.ceil(relation.gridCount / 96));
  for (let i = 0; study.pulseLayerVisible && i < relation.gridCount; i += gridStride) {
    const phase = i / relation.gridCount;
    const hit = phase * relation.cycleSteps;
    const last = hit + Math.floor((progress-hit)/relation.cycleSteps)*relation.cycleSteps;
    const age = (progress-last)/getReferenceStepsPerSecond(study.reference)*1000;
    const remaining = animate && study.playing && last >= 0 ? impactRemaining(age,REFERENCE_BEAT_FLASH_DURATION) : 0;
    if (remaining > 0) {
      for (const radius of [sourceRadius,newRadius]) {
        const p = point(phase,radius);
        drawVoiceImpactBloom(ctx,p.x,p.y,remaining,.2,'#94a3b8');
      }
    }
    ctx.fillStyle = stage === 'adopted' ? 'rgba(148,163,184,.15)' : 'rgba(148,163,184,.42)'; dot(phase, sourceRadius, 1.8);
    ctx.fillStyle = stage === 'original' ? 'rgba(148,163,184,.15)' : 'rgba(148,163,184,.42)'; dot(phase, newRadius, 1.8);
  }
  const drawPulse = (count: number, interval: number, origin: number, radius: number, color: string, opacity: number, main: boolean, moving: boolean) => {
    ctx.globalAlpha = opacity; ctx.strokeStyle = color; ctx.lineWidth = main ? 2 : 1.5;
    ctx.beginPath(); ctx.arc(cx,cy,radius,0,TAU); ctx.globalAlpha = opacity * .18; ctx.stroke(); ctx.globalAlpha = opacity;
    const visibleCount = Math.min(count,96);
    const phases = Array.from({length:visibleCount}, (_,i) => wrap(origin / relation.cycleSteps + i / count));
    ctx.beginPath(); phases.forEach((phase,i) => { const p=point(phase,radius); if(i===0)ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y); });
    if (count <= 96 && count > 2) ctx.closePath();
    ctx.stroke();
    if (study.showPhraseFill && main && count > 2 && count <= 96) { ctx.globalAlpha = .035; ctx.fillStyle = color; ctx.fill(); ctx.globalAlpha = opacity; }
    phases.forEach((phase,i) => {
      // Keep a release on each vertex, rather than switching the bloom to the next beat.
      const firstHit = origin + i * interval;
      const lastHit = firstHit + Math.floor((progress - firstHit) / relation.cycleSteps) * relation.cycleSteps;
      const ageMs = (progress - lastHit) / getReferenceStepsPerSecond(study.reference) * 1000;
      const remaining = moving && lastHit >= -1e-8 ? impactRemaining(ageMs, REFERENCE_BEAT_FLASH_DURATION) : 0;
      const intensity = getVoiceImpactIntensity(remaining);
      const p = point(phase,radius);
      drawVoiceImpactBloom(ctx,p.x,p.y,remaining,.72,color);
      ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = (2 + intensity * 18) * glow;
      dot(phase,radius,4+intensity*2.2); ctx.shadowBlur=0;
      if (study.showStepLabels) {
        const label = point(phase,radius + 13);
        ctx.font = '9px "SF Mono", monospace'; ctx.fillStyle=color;
        ctx.fillText(String(i+1),label.x,label.y);
      }
      if (intensity > 0) {
        ctx.save(); ctx.globalAlpha *= intensity*.7; ctx.fillStyle='#f0f9ff';
        dot(phase,radius,2+intensity); ctx.restore();
      }
    });
    if (moving && progress >= origin) {
      ctx.fillStyle=color; dot(wrap(progress/relation.cycleSteps),radius,3);
    }
    ctx.globalAlpha=1;
  };
  drawPulse(relation.sourceBeats,relation.sourceSteps,m.sourceOrigin ?? 0,sourceRadius,m.sourceVoice === 'new' ? CYAN : '#cbd5e1',layout.sourceOpacity,!m.adopted,sourceLive);
  drawPulse(relation.newBeats,relation.newSteps,m.origin,newRadius,stage === 'original' ? '#94a3b8' : m.newVoice === 'source' ? '#cbd5e1' : CYAN,stage === 'original' ? .17 : .9,stage !== 'original',newLive);
  // Group only the active reference; the competing polygon explains the proposal.
  if (study.showPhraseGroupings) {
    const count = m.adopted ? relation.newBeats : relation.sourceBeats;
    const interval = m.adopted ? relation.newSteps : relation.sourceSteps;
    const origin = m.adopted ? m.origin : (m.sourceOrigin ?? 0);
    const radius = (m.adopted ? newRadius : sourceRadius) + 8;
    const divisions = interval / relation.gridUnit;
    if (count <= 32 && Number.isFinite(divisions)) {
      ctx.save(); ctx.strokeStyle='rgba(125,211,252,.3)'; ctx.fillStyle='#bae6fd';
      ctx.lineWidth=1; ctx.font='9px "SF Mono", monospace';
      for (let i=0;i<count;i++) {
        const phase=origin/relation.cycleSteps+i/count;
        const gap=Math.min(.012,.12/count);
        ctx.beginPath(); ctx.arc(cx,cy,radius,(phase+gap)*TAU-Math.PI/2,(phase+1/count-gap)*TAU-Math.PI/2); ctx.stroke();
        const label=point(phase+.5/count,radius+10);
        ctx.fillText(String(Number(divisions.toFixed(2))),label.x,label.y);
      }
      ctx.restore();
    }
  }
  if (!m.hideRiff) {
  // Give the riff its own protected space. Its revolution remains the actual riff cycle.
  const grid = m.riffGrid;
  const riffRadius = outerRadius * .245;
  ctx.fillStyle = 'rgba(16,16,23,.97)';
  ctx.beginPath(); ctx.arc(cx,cy,outerRadius*.31,0,TAU); ctx.fill();
  // This small clock measures one adopted pulse, independently of the riff's
  // step count. Seven riff steps can cross its four sixteenth-note divisions.
  if (grid) {
    const timingRadius = riffRadius + Math.min(10, outerRadius * .035);
    const divisions = grid.subdivision / 4;
    const pulsePhase = wrap((progress - grid.origin) / (grid.stepSteps * divisions));
    ctx.lineWidth = 1;
    for (let i = 0; i < divisions; i++) {
      const phase = i / divisions;
      const a = point(phase,timingRadius - (i === 0 ? 3 : 2));
      const b = point(phase,timingRadius + (i === 0 ? 4 : 2));
      ctx.strokeStyle = i === 0 ? '#bae6fd' : CYAN;
      ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
      if (i === 0) {
        const ageMs = pulsePhase * grid.stepSteps * divisions / getReferenceStepsPerSecond(study.reference) * 1000;
        const remaining = animate && study.playing && progress >= grid.origin ? impactRemaining(ageMs,REFERENCE_BEAT_FLASH_DURATION) : 0;
        const p = point(phase,timingRadius);
        drawVoiceImpactBloom(ctx,p.x,p.y,remaining,.3,CYAN);
      }
    }
  }
  // One node per riff step, even after fitting. Only the playback clock changes.
  const riffPoints = getRiffPhrasePoints(grid && study.morph ? {...study,morph:undefined} : study,cx,cy,riffRadius);
  const shapePoints = riffPoints.filter(p => study.morph && !grid ? p.accented : p.active);
  const color = study.riff.color;
  ctx.strokeStyle = `${color}28`; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx,cy,riffRadius,0,TAU); ctx.stroke();
  if (shapePoints.length > 1) {
    ctx.beginPath(); shapePoints.forEach((p,i) => { if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y); });
    if(shapePoints.length>2)ctx.closePath();
    ctx.strokeStyle = `${color}cc`; ctx.lineWidth = 1.5; ctx.stroke();
    if (study.showPhraseFill) { ctx.fillStyle = `${color}0a`; ctx.fill(); }
  }
  const riffPhase = getPhraseProgressAtReferenceProgress(study,riffProgress)/study.riff.stepCount;
  riffPoints.forEach(p => {
    const remaining = animate && riffAttackUntil
      ? study.playing && p.active ? Math.max(0,Math.min(1,((riffAttackUntil[p.index] ?? 0)-now)/riffAttackDuration(p.accented))) : 0
      : modulationRiffBloom(study,riffProgress,p.index).remaining;
    const strength = getVoiceImpactIntensity(remaining);
    drawVoiceImpactBloom(ctx,p.x,p.y,remaining,.48,color);
    ctx.fillStyle = p.active ? color : 'rgba(148,163,184,.35)';
    ctx.shadowColor=color; ctx.shadowBlur=(p.active ? 2+strength*18 : 0)*glow;
    ctx.beginPath();ctx.arc(p.x,p.y,(p.accented?3.5:p.active?2.5:1.5)+strength*1.5,0,TAU);ctx.fill();ctx.shadowBlur=0;
    if (grid && strength > 0) {
      ctx.strokeStyle = `rgba(56,189,248,${strength*.85})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x,p.y,5+strength*2,0,TAU); ctx.stroke();
    }
  });
  if(study.playing) {
    ctx.fillStyle=`${color}80`; dot(wrap(riffPhase+study.riff.rotationOffset/360),riffRadius,1.7);
  }
  }
  if (!showCaptions) { ctx.restore(); return; }
  const color = study.riff.color;
  const riffRadius = outerRadius * .245;
  ctx.font = '9px "SF Mono", monospace'; ctx.fillStyle = `${color}aa`;
  const riffLabel = `RIFF · ${study.riff.stepCount} STEPS`;
  const riffLabelY = cy + riffRadius + 26;
  if (!m.hideRiff) ctx.fillText(riffLabel,cx,riffLabelY);
  if (m.riffGrid && !m.hideRiff) {
    const grid = m.riffGrid;
    ctx.font = '8px "SF Mono", monospace'; ctx.fillStyle = '#7dd3fc';
    ctx.fillText(`${modulationNoteName(grid.subdivision,2,true).toUpperCase()} · NEW PULSE`,cx,riffLabelY+13);
  }
  const labelY = cy + outerRadius + 25;
  ctx.font = '11px "SF Mono", monospace'; ctx.fillStyle = '#7dd3fc';
  ctx.fillText(`${stage === 'original' ? 'ORIGINAL PULSE' : stage === 'preview' ? 'BOTH PULSES' : 'MAIN PULSE'} · ${stage !== 'adopted' ? `${Number(study.reference.bpm.toFixed(2))} → ${Number(modulationBpm(study).toFixed(2))}` : Number(modulationBpm(study).toFixed(2))} BPM`,cx,labelY);
  ctx.font = '9px "SF Mono", monospace'; ctx.fillStyle='rgba(255,255,255,.48)';
  ctx.fillText(modulationBeatCaption(study),cx,labelY+17,Math.max(220,outerRadius*2.2));
  ctx.fillText(modulationSharedGridCaption(study),cx,labelY+31,Math.max(220,outerRadius*2.2));
  ctx.restore();
}
