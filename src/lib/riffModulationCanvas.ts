import { getRiffGroupingArc } from './riffCycleLayout';
import { transformationProgress } from './riffTransformTiming';
import { getVoiceImpactIntensity, drawVoiceImpactBloom, REFERENCE_BEAT_FLASH_DURATION, riffAttackDuration, impactRemaining } from './riffImpact';
import type { RiffCycleStudy } from './riffCycleStudy';
import { getReferenceStepsPerSecond, getRiffPhrasePoints, getPhraseProgressAtReferenceProgress } from './riffCycleStudy';
import { canConnectModulationGrids, riffPeriod, modulationBpm, modulationRelationship, modulationShapeLayout, modulationPlaybackStage, modulationRiffBloom, modulationBeatCaption, modulationSharedGridCaption, modulationNoteName } from './riffModulation';

const TAU = Math.PI * 2;
const wrap = (n: number) => ((n % 1) + 1) % 1;
const CYAN = '#38bdf8';
const gridLocks = new WeakMap<CanvasRenderingContext2D, { key: string; at: number; adopted: boolean; direction: number }>();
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
  const fit = m.riffGrid;
  const lockKey = fit ? `${fit.subdivision}:${fit.stepSteps}:${m.adopted}` : '';
  let lock = gridLocks.get(ctx);
  if (!lock || lock.key !== lockKey || lock.adopted !== m.adopted || lock.direction !== (m.direction ?? 0)) {
    const justAdopted = Boolean(lock && m.adopted && (!lock.adopted || lock.direction !== (m.direction ?? 0)));
    lock = {key:lockKey,at:justAdopted && fit ? now : -Infinity,adopted:m.adopted,direction:m.direction ?? 0};
    gridLocks.set(ctx,lock);
  }
  const lockAge = now-lock.at;
  const lockFlash = animate && fit ? Math.max(0,1-lockAge/450) : 0;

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
  const drawSubdivisionImpact = (phase:number,radius:number,remaining:number,color:string) => {
    if (remaining<=0) return;
    const intensity=getVoiceImpactIntensity(remaining), p=point(phase,radius);
    ctx.save();
    drawVoiceImpactBloom(ctx,p.x,p.y,remaining,.72,color);
    ctx.globalAlpha=Math.min(1,.42+intensity*.58);
    ctx.fillStyle=color; ctx.shadowColor=color;ctx.shadowBlur=(2+intensity*18)*glow;
    dot(phase,radius,1.8+intensity*2.2);
    ctx.shadowBlur=0;ctx.globalAlpha=intensity*.85;ctx.fillStyle='#f0f9ff';
    dot(phase,radius,1+intensity);
    ctx.restore();
  };
  const stage = modulationPlaybackStage(study);
  const sourceLive = stage !== 'adopted' && study.playing;
  const newLive = stage !== 'original' && study.playing;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const gridStride = Math.max(1, Math.ceil(relation.gridCount / 96));
  for (let i = 0; i < relation.gridCount; i += gridStride) {
    const phase = i / relation.gridCount;
    const a = point(phase, sourceRadius), b = point(phase, newRadius);
    if (relation.gridCount <= 48) {
      ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.lineWidth = 1;
      ctx.strokeStyle = stage === 'preview' ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.035)'; ctx.stroke();
    }
    const sourceColor = m.sourceVoice === 'new' ? CYAN : '#cbd5e1';
    const newColor = m.newVoice === 'source' ? '#cbd5e1' : CYAN;
    ctx.save();
    ctx.globalAlpha = stage === 'adopted' ? .15 : .42;
    ctx.fillStyle = study.showPhraseGroupings && stage !== 'adopted' ? sourceColor : '#94a3b8';
    if (m.adopted || !m.riffGrid) dot(phase,sourceRadius,1.8);
    ctx.globalAlpha = stage === 'original' ? .15 : .42;
    ctx.fillStyle = study.showPhraseGroupings && stage !== 'original' ? newColor : '#94a3b8';
    if (!m.adopted) dot(phase,newRadius,1.8);
    ctx.restore();
    const hit = phase * relation.cycleSteps;
    const last = hit + Math.floor((progress-hit)/relation.cycleSteps)*relation.cycleSteps;
    const age = (progress-last)/getReferenceStepsPerSecond(study.reference)*1000;
    const remaining = study.pulseLayerVisible && animate && study.playing && last >= 0 ? impactRemaining(age,REFERENCE_BEAT_FLASH_DURATION) : 0;
    if (remaining > 0 && !m.adopted && !m.riffGrid) {
      for (const radius of [m.adopted ? newRadius : sourceRadius]) {
        drawSubdivisionImpact(phase,radius,remaining,m.adopted ? newColor : sourceColor);
      }
    }
  }
  if (m.adopted || m.riffGrid) {
    const activeRadius = m.adopted ? newRadius : sourceRadius;
    const activeInterval = m.adopted ? relation.newSteps : relation.sourceSteps;
    const activeOrigin = m.adopted ? m.origin : (m.sourceOrigin ?? 0);
    const divisions = (m.riffGrid?.subdivision ?? m.groupingSubdivision ?? study.reference.subdivision)/4;
    const count = (m.adopted ? relation.newBeats : relation.sourceBeats)*divisions;
    const interval = activeInterval/divisions;
    const color = m.adopted ? (m.newVoice === 'source' ? '#cbd5e1' : CYAN) : (m.sourceVoice === 'new' ? CYAN : '#cbd5e1');
    for (let i=0;i<count;i+=Math.max(1,Math.ceil(count/192))) {
      const phase=wrap(activeOrigin/relation.cycleSteps+i/count);
      ctx.save(); ctx.globalAlpha=.42; ctx.fillStyle=color; dot(phase,activeRadius,1.8); ctx.restore();
      const hit=activeOrigin+i*interval;
      const last=hit+Math.floor((progress-hit)/relation.cycleSteps)*relation.cycleSteps;
      const age=(progress-last)/getReferenceStepsPerSecond(study.reference)*1000;
      const remaining=study.pulseLayerVisible && animate && study.playing && last>=0 ? impactRemaining(age,REFERENCE_BEAT_FLASH_DURATION) : 0;
      drawSubdivisionImpact(phase,activeRadius,remaining,color);
    }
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
      if (study.showPhraseGroupings && main) {
        ctx.strokeStyle=color; ctx.lineWidth=1;
        const node=point(phase,radius);
        ctx.beginPath(); ctx.arc(node.x,node.y,7+intensity*2,0,TAU); ctx.stroke();
      }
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
  // Adoption promotes the new pulse grouping; preview alone shows both.
  if (study.showPhraseGroupings) {
    for (const useNew of stage === 'preview' ? [false,true] : [m.adopted]) {
    const count = useNew ? relation.newBeats : relation.sourceBeats;
    const interval = useNew ? relation.newSteps : relation.sourceSteps;
    const origin = useNew ? m.origin : (m.sourceOrigin ?? 0);
    const radius = useNew ? newRadius : sourceRadius;
    const divisions = (useNew === m.adopted && (m.adopted || m.riffGrid)) ? (m.riffGrid?.subdivision ?? m.groupingSubdivision ?? study.reference.subdivision)/4 : interval / relation.gridUnit;
    const groupingColor = useNew
      ? (m.newVoice === 'source' ? '#cbd5e1' : CYAN)
      : (m.sourceVoice === 'new' ? CYAN : '#cbd5e1');
    if (count <= 32 && Number.isFinite(divisions)) {
      ctx.save(); ctx.strokeStyle=groupingColor; ctx.fillStyle=groupingColor;
      ctx.globalAlpha=.72; ctx.shadowColor=groupingColor; ctx.shadowBlur=10*glow;
      ctx.lineWidth=1.45; ctx.font='9px "SF Mono", monospace';
      for (let i=0;i<count;i++) {
        const phase=origin/relation.cycleSteps+i/count;
        const arc=getRiffGroupingArc(phase*TAU-Math.PI/2,(phase+1/count)*TAU-Math.PI/2);
        if (!arc || divisions<=1) continue;
        ctx.beginPath(); ctx.arc(cx,cy,radius,arc[0],arc[1]); ctx.stroke();
        const label=point(phase+.5/count,radius+16);
        ctx.fillText(String(Number(divisions.toFixed(2))),label.x,label.y);
      }
      ctx.restore();
    }
  }
  }
  if (!m.hideRiff) {
  // Give the riff its own protected space. Its revolution remains the actual riff cycle.
  const grid = m.riffGrid;
  const riffRadius = outerRadius * .245;
  ctx.fillStyle = 'rgba(16,16,23,.97)';
  ctx.beginPath(); ctx.arc(cx,cy,outerRadius*.31,0,TAU); ctx.fill();
  if (grid) {
    const timingRadius=riffRadius+Math.min(10,outerRadius*.035);
    const divisions=grid.subdivision/4;
    ctx.save();ctx.lineWidth=1;
    for(let i=0;i<divisions;i++) {
      const phase=i/divisions;
      const a=point(phase,timingRadius-(i===0?3:2));
      const b=point(phase,timingRadius+(i===0?4:2));
      ctx.strokeStyle=i===0?'#bae6fd':CYAN;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    }
    ctx.restore();
  }
  // One node per riff step, even after fitting. Only the playback clock changes.
  const riffPoints = getRiffPhrasePoints(grid && study.morph ? {...study,morph:undefined} : study,cx,cy,riffRadius);
  if (m.connectGrids && canConnectModulationGrids(study)) {
    const period=riffPeriod(study), loops=Math.round(relation.cycleSteps/period);
    ctx.save(); ctx.strokeStyle='rgba(148,163,184,.065)'; ctx.lineWidth=.8;
    for (let loop=0;loop<Math.min(loops,96);loop++) {
      for (const node of riffPoints) {
        const time=loop*period+(grid ? node.index*grid.stepSteps : (study.morph?.positions[node.index] ?? node.index));
        const phase=wrap(time/relation.cycleSteps);
        const a=point(phase,sourceRadius),b=point(phase,newRadius);
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(node.x,node.y);ctx.stroke();
        ctx.fillStyle='#94a3b8';dot(phase,sourceRadius,1.8);dot(phase,newRadius,1.8);
      }
    }
    ctx.restore();
  }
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
  if (lockFlash>0) {
    ctx.save();
    ctx.globalAlpha=lockFlash*.45;
    ctx.fillStyle='#bae6fd';
    // One shared envelope: every node flashes together, independent of playback.
    for(const node of riffPoints) {
      ctx.beginPath();ctx.arc(node.x,node.y,2.5,0,TAU);ctx.fill();
    }
    ctx.restore();
  }
  if (animate && grid && lockAge>=0 && lockAge<1000) {
    ctx.save();ctx.globalAlpha=Math.min(1,(1000-lockAge)/250);
    ctx.font='9px "SF Mono", monospace';ctx.textAlign='center';ctx.fillStyle='#bae6fd';
    ctx.shadowColor='#080b12';ctx.shadowBlur=5;ctx.lineWidth=3;ctx.strokeStyle='#080b12';
    const text=`Locked to ${modulationNoteName(grid.subdivision,2,true)}`;
    ctx.strokeText(text,cx,cy+riffRadius+16);ctx.fillText(text,cx,cy+riffRadius+16);ctx.restore();
  }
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
