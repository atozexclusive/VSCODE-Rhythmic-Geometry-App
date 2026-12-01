import { useState, useId, type ReactNode } from 'react';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import { adoptModulation, canAdoptModulation, chooseModulationSpan, modulationBpm, modulationSpan, undoModulation, modulationRelationship, modulationPlaybackStage, reverseModulation, nextModulationBpm, exitModulation, fitModulationRiff, keepModulationRiffTiming, modulationRiffSubdivisions } from '../lib/riffModulation';
import { StudyShellButton } from './StudyInstrumentShell';

const beatNames = { 2: 'Half note', 4: 'Quarter note', 8: 'Eighth note' } as const;
export default function RiffModulationControls({ study, onChange, children, timingControls }: { study: RiffCycleStudy; onChange: (study: RiffCycleStudy) => void; children?: ReactNode; timingControls?: ReactNode }) {
  const beatId = useId();
  const riffGridId = useId();
  const [fitSubdivision, setFitSubdivision] = useState(16);
  const [pendingStart, setPendingStart] = useState<number | null>(null);
  const m = study.modulation;
  const start = Math.min(m?.start ?? 0, study.riff.stepCount - 1);
  const end = Math.min(m?.end ?? 3, study.riff.stepCount - 1);
  const value = m?.beatValue ?? 4;
  const draft = m ? study : chooseModulationSpan(study, start, end, value);
  const bpm = modulationBpm(draft);
  const stage = modulationPlaybackStage(draft);
  const relation = modulationRelationship(draft);
  const fitsCurrentPulse = Boolean(m?.riffGrid && Math.abs(m.riffGrid.stepSteps - m.pulseSteps * 4 / m.riffGrid.subdivision) < 1e-8);
  const locked = study.riffSequenceEnabled || study.landingEditEnabled || study.overlay.enabled;
  const span = m ? { duration: m.pulseSteps * 4 / m.beatValue } : modulationSpan(study, start, end);
  const format = (n: number) => Number(n.toFixed(2)).toString();
  const choose = (a: number, b: number) => { setPendingStart(null); onChange(chooseModulationSpan(study,a,b,value)); };
  const foldClass = 'group overflow-hidden rounded-xl border border-white/10 bg-white/[0.025]';
  return <section aria-label="Modulate editor" className="space-y-2 text-[11px]">
    <div className="space-y-3 rounded-xl border border-sky-400/20 bg-gradient-to-br from-sky-400/[0.07] to-[#111116]/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-white/75">{stage === 'original' ? 'Original + riff' : stage === 'preview' ? 'Both pulses + riff' : 'New pulse + riff'}</span>
        <button type="button" className="min-h-6 rounded px-1 text-[10px] text-white/40 hover:bg-white/5 hover:text-white/80" aria-label="Exit Modulate" title="Keep the current tempo and return to the riff editor" onClick={()=>onChange(exitModulation(study))}>Exit</button>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-[10px] text-slate-300/65">{relation.sourceBeats} original <span className="px-1 text-white/25">↔</span> <span className="text-sky-300">{relation.newBeats} new</span></span>
        <output aria-live="polite" className="font-mono text-[14px] text-sky-200">{m?.adopted?'':`${format(study.reference.bpm)} → `}{format(bpm)}<span className="ml-1 text-[8px] text-white/35">BPM</span></output>
      </div>
      <div className="flex items-center gap-2">
        <StudyShellButton size="square" className="!h-8 !w-8 !rounded-lg" aria-label="Decrease modulation grouping" disabled={locked||end===(start+1)%study.riff.stepCount} onClick={()=>choose(start,(end-1+study.riff.stepCount)%study.riff.stepCount)}>−</StudyShellButton>
        <span className="flex-1 rounded-lg border border-sky-400/15 bg-sky-400/5 py-1.5 text-center font-mono text-[12px] text-sky-200">{format(span.duration)} <span className="text-[9px] text-white/40">source steps</span></span>
        <StudyShellButton size="square" className="!h-8 !w-8 !rounded-lg" aria-label="Increase modulation grouping" disabled={locked||end===start} onClick={()=>choose(start,(end+1)%study.riff.stepCount)}>+</StudyShellButton>
      </div>
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <label htmlFor={beatId} className="text-white/45">Becomes</label>
        <select id={beatId} aria-label="New beat value" value={value} disabled={locked} onChange={e=>onChange(chooseModulationSpan(study,start,end,Number(e.target.value) as 2|4|8))} className="rounded-lg border border-white/10 bg-[#181b24] px-2 py-1 text-white/80">{([2,4,8] as const).map(v=><option key={v} value={v}>{beatNames[v]}</option>)}</select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <StudyShellButton size="compact" className="!px-1 !text-[9px] !tracking-normal" disabled={locked||pendingStart!==null} aria-pressed={Boolean(m?.preview)} onClick={()=>onChange(m?.adopted ? {...reverseModulation(study,true),playing:true} : {...draft,playing:true,modulation:{...draft.modulation!,preview:!m?.preview}})}>{m?.preview?'Stop preview':m?.adopted || m?.proposalKind === 'reverse' ? 'Preview reverse' : 'Preview new pulse'}</StudyShellButton>
        <StudyShellButton size="compact" tone="blue" className="!px-1 !text-[9px] !tracking-normal" disabled={locked||pendingStart!==null||!canAdoptModulation(m?.adopted ? reverseModulation(study) : draft)} onClick={()=>onChange(adoptModulation(m?.adopted ? reverseModulation(study) : draft))}>{m?.adopted || m?.proposalKind === 'reverse' ? 'Adopt reverse' : 'Adopt pulse'}</StudyShellButton>
      </div>
      {m?.adopted ? <div className="flex items-center justify-between text-[9px] text-white/40"><span>Reverse → {format(nextModulationBpm(study))} BPM</span><button type="button" className="min-h-6 px-1 hover:text-white" onClick={()=>onChange(undoModulation(study))}>Undo modulation</button></div> : null}
      <p className="text-[9px] text-white/35" aria-live="polite">{stage === 'original' ? 'New pulse shown dimmed. Preview plays both.' : stage === 'preview' ? 'Preview compares both pulses. Adopt keeps the new one.' : 'Adopted: new metronome only.'}</p>
    </div>
    {m?.adopted ? <div className="space-y-2 rounded-xl border border-sky-400/20 bg-sky-400/[0.04] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-white/75">Riff timing</span>
        <span role="status" className="font-mono text-[9px] text-sky-200">{m.riffGrid ? `${fitsCurrentPulse ? '● Locked' : 'Kept grid'} · ${modulationRiffSubdivisions.find(o=>o.value===m.riffGrid?.subdivision)?.short}` : 'Original spacing'}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <StudyShellButton size="compact" className="!px-1 !text-[9px] !tracking-normal" aria-pressed={!m.riffGrid} onClick={()=>onChange(keepModulationRiffTiming(study))}>Keep timing</StudyShellButton>
        <StudyShellButton size="compact" tone="blue" className="!px-1 !text-[9px] !tracking-normal" aria-pressed={fitsCurrentPulse} onClick={()=>onChange(fitModulationRiff(study,m.riffGrid?.subdivision ?? fitSubdivision))}>Fit to new grid</StudyShellButton>
      </div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={riffGridId} className="text-[10px] text-white/45">Riff subdivision</label>
        <select id={riffGridId} value={m.riffGrid?.subdivision ?? fitSubdivision} onChange={e=>{const subdivision=Number(e.target.value);setFitSubdivision(subdivision);if(m.riffGrid)onChange(fitModulationRiff(study,subdivision));}} className="max-w-[60%] rounded-lg border border-white/10 bg-[#181b24] px-2 py-1 text-[10px] text-white/80">
          {modulationRiffSubdivisions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>
      <p className="text-[9px] leading-relaxed text-white/40">{m.riffGrid && !fitsCurrentPulse ? 'The riff keeps its previous fitted spacing. Fit again to follow this pulse.' : m.riffGrid ? 'Same hits, rests and accents. Notes now follow the adopted grid; the riff length changes.' : 'Keep the riff’s original spacing, or place its steps on the new pulse. Fitting does not stretch it to a bar.'}</p>
    </div> : null}
    <details className="group rounded-xl border border-white/10 bg-white/[0.025]">
      <summary className="cursor-pointer px-2.5 py-2 text-white/65">Grouping · {format(span.duration)} source steps</summary>
      <div className="space-y-2 border-t border-white/5 p-2">
        {!study.morph ? <div className="grid grid-cols-4 gap-1">{[2,3,4,5].map(n => <StudyShellButton key={n} size="compact" disabled={locked || n>=study.riff.stepCount} className="!px-1 !tracking-normal" onClick={() => choose(start,(start+n)%study.riff.stepCount)}>{n}</StudyShellButton>)}</div> : null}
        <div className="flex items-center gap-2 text-white/55">{(['From','To'] as const).map(label => <label key={label} className="flex min-w-0 flex-1 items-center gap-1">{label}<select aria-label={`${label} span node`} value={label==='From'?start:end} disabled={locked} className="min-w-0 flex-1 rounded border border-white/10 bg-[#181b24] p-1" onChange={e => choose(label==='From'?Number(e.target.value):start,label==='To'?Number(e.target.value):end)}>{Array.from({length:study.riff.stepCount},(_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label>)}</div>
        {study.riff.stepCount<=16 ? <div className="flex flex-wrap gap-1">{Array.from({length:study.riff.stepCount},(_,i)=><button key={i} type="button" aria-label={`Span node ${i+1}`} aria-pressed={i===(pendingStart??start)||(pendingStart===null&&i===end)} disabled={locked} onClick={()=>{if(pendingStart===null)setPendingStart(i);else choose(pendingStart,i);}} className={`h-6 min-w-6 rounded border text-[9px] ${i===(pendingStart??start)||(pendingStart===null&&i===end)?'border-sky-400/50 text-sky-200':'border-white/10 text-white/40'}`}>{i+1}</button>)}</div>:null}
        {pendingStart!==null?<p className="text-[9px] text-white/40">Choose the end node. Same node selects a full cycle.</p>:null}
      </div>
    </details>
    <details className={foldClass}>
      <summary className="cursor-pointer px-3 py-2.5 text-[10px] text-white/65">Metronomes <span className="float-right text-[9px] text-white/30">{stage === 'original' ? 'Original only' : stage === 'preview' ? 'Both pulses' : 'New only'}</span></summary>
      <div className="space-y-1 border-t border-white/5 p-2">
        {([{key:'sourceSoundEnabled',label:study.modulation?.sourceVoice === 'new' ? 'Original · high tick' : 'Original · low click',color:'#cbd5e1'},{key:'newSoundEnabled',label:study.modulation?.newVoice === 'source' ? 'New · low click' : 'New · high tick',color:'#38bdf8'}] as const).map(item => {
          const available = item.key === 'sourceSoundEnabled' ? stage !== 'adopted' : stage !== 'original';
          const checked = available && draft.modulation?.[item.key] !== false;
          return <button key={item.key} type="button" role="switch" aria-label={item.label} aria-checked={checked} disabled={!available}
            onClick={()=>onChange({...draft,modulation:{...draft.modulation!,[item.key]:draft.modulation?.[item.key]===false}})}
            className="flex min-h-8 w-full items-center justify-between rounded-lg px-2 text-[10px] text-white/65 enabled:hover:bg-white/5 disabled:opacity-40">
            <span><span style={{color:item.color}}>●</span> {item.label}</span>
            <span className="text-[9px] text-white/40">{!available ? item.key === 'sourceSoundEnabled' ? 'Reference' : 'In preview' : checked ? 'On' : 'Off'}</span>
          </button>;
        })}
      </div>
    </details>
    {timingControls ? <details className={foldClass}>
      <summary className="cursor-pointer px-3 py-2.5 text-[10px] text-white/65">Bar & restart</summary>
      <div className="space-y-2 border-t border-white/5 p-2">{timingControls}<p className="text-[9px] text-white/35">Bar restarts reset the riff and pulse clocks together. Free lets them continue.</p></div>
    </details> : null}
    {children ? <details className={foldClass}>
      <summary className="cursor-pointer px-3 py-2.5 text-[10px] text-white/65">Riff notes <span className="float-right font-mono text-[9px] text-white/30">{study.riff.stepCount} steps</span></summary>
      <div className="border-t border-white/5 p-2">{children}</div>
    </details> : null}
    {!m?.adopted&&!canAdoptModulation(draft)&&!locked?<p className="text-[10px] text-amber-200/65">Choose a span giving 45–320 BPM.</p>:null}
    {locked?<p className="text-[10px] text-white/35">Use a single riff with Ending and Overlay off.</p>:null}
  </section>;
}
