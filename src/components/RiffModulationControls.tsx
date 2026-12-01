import { useEffect, useId, type ReactNode } from 'react';
import { ArrowRightToLine, Undo2, Square, RotateCcw, LogOut, CircleHelp } from 'lucide-react';
import './RiffModulationControls.css';
import InstrumentActionButton from './InstrumentActionButton';
import RiffModulationTransitionControls, { type ModulationTransitionControls } from './RiffModulationTransitionControls';
import { RIFF_MAX_STEP_COUNT, type RiffCycleStudy } from '../lib/riffCycleStudy';
import { adoptModulation, canAdoptModulation, chooseModulationSpan, modulationBpm, undoModulation, modulationPlaybackStage, reverseModulation, nextModulationBpm, exitModulation, fitModulationRiff, keepModulationRiffTiming, modulationRiffSubdivisions, resetModulation, currentModulationGrid, currentModulationStepCount, chooseModulationSteps, modulationNoteName, modulationNoteEquation, modulationSharedGridCaption, normalizeModulationBeat } from '../lib/riffModulation';
import { StudyShellButton } from './StudyInstrumentShell';

export default function RiffModulationControls({ study, onChange, children, timingControls, onOpenGuide, transition }: { study: RiffCycleStudy; onChange: (study: RiffCycleStudy) => void; children?: ReactNode; timingControls?: ReactNode; onOpenGuide?: () => void; transition?: ModulationTransitionControls }) {
  const riffGridId = useId();
  const m = study.modulation;
  const start = Math.min(m?.start ?? 0, study.riff.stepCount - 1);
  const end = Math.min(m?.end ?? 3, study.riff.stepCount - 1);
  // Migrate earlier saved target-note choices to the single-beat workflow.
  useEffect(() => {
    const normalized = normalizeModulationBeat(study);
    if (normalized !== study) onChange(normalized);
  }, [study, onChange]);
  const draft = m ? study : chooseModulationSpan(study, start, end);
  const bpm = modulationBpm(draft);
  const stage = modulationPlaybackStage(draft);
  const fitsCurrentPulse = Boolean(m?.riffGrid && Math.abs(m.riffGrid.stepSteps - m.pulseSteps * 4 / m.riffGrid.subdivision) < 1e-8);
  const locked = study.riffSequenceEnabled || study.landingEditEnabled || study.overlay.enabled;
  const stepCount = currentModulationStepCount(draft);
  const currentGrid = currentModulationGrid(draft);
  const stepLabel = modulationNoteName(currentGrid.subdivision,stepCount);
  const format = (n: number) => Number(n.toFixed(2)).toString();

  const isReverse = Boolean(m?.adopted || m?.proposalKind === 'reverse');
  const adoptDraft = m?.adopted ? reverseModulation(study) : draft;
  const foldClass = 'group overflow-hidden rounded-xl border border-white/10 bg-white/[0.025]';
  return <section aria-label="Modulate editor" data-guide="modulation-overview" className="space-y-2 text-[11px]">
    <fieldset disabled={transition?.stage != null} className="min-w-0 space-y-2 disabled:opacity-65">
    <div className="space-y-2 rounded-xl border border-sky-400/20 bg-gradient-to-br from-sky-400/[0.07] to-[#111116]/70 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 text-[10px] text-sky-200" title="The selected notes become one new beat; tempo is measured in quarter-note beats">{modulationNoteEquation(draft)}</span>
        <div className="flex items-center gap-2">
          <output aria-live="polite" className="font-mono text-[13px] text-sky-200">{m?.adopted?'':`${format(study.reference.bpm)} → `}{format(bpm)}<span className="ml-1 text-[8px] text-white/35">BPM</span></output>
          {onOpenGuide ? <button type="button" onClick={onOpenGuide} aria-label="Open Modulation guide" title="Modulation guide" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-300/20 text-sky-200/75 hover:bg-sky-300/10 focus-visible:outline-2 focus-visible:outline-sky-300"><CircleHelp size={15} /></button> : null}
        </div>
      </div>
      <div data-guide="modulation-grouping" className="flex items-center gap-1.5">
        <StudyShellButton size="square" className="!h-8 !w-8 !rounded-lg" aria-label="Decrease modulation grouping" disabled={locked||stepCount<=1} onClick={()=>onChange(chooseModulationSteps(draft,Math.max(1,Math.floor(stepCount-1e-8))))}>−</StudyShellButton>
        <span className="min-w-0 flex-1 text-center font-mono text-[12px] text-sky-200" aria-label="Grouping in current grid steps" title="Steps on the current pulse grid">{format(stepCount)} <span className="text-[9px] text-white/55">{stepLabel}</span></span>
        <StudyShellButton size="square" className="!h-8 !w-8 !rounded-lg" aria-label="Increase modulation grouping" disabled={locked||stepCount>=RIFF_MAX_STEP_COUNT} onClick={()=>onChange(chooseModulationSteps(draft,Math.min(RIFF_MAX_STEP_COUNT,Math.ceil(stepCount+1e-8))))}>+</StudyShellButton>

      </div>
      <div data-guide="modulation-listen" className="instrument-actions">
        <InstrumentActionButton label={m?.preview ? 'Stop' : 'Preview'} detail={m?.preview ? 'Both pulses on' : isReverse ? 'Reverse pulse' : 'Hear both pulses'}
          disabled={locked} active={Boolean(m?.preview)} aria-label={m?.preview ? 'Stop preview' : isReverse ? 'Preview reverse' : 'Preview new pulse'}
          onClick={()=>onChange(m?.adopted ? {...reverseModulation(study,true),playing:true} : {...draft,playing:true,modulation:{...draft.modulation!,preview:!m?.preview}})}
          indicator={m?.preview ? <span className="riff-mod-live-dot" aria-hidden="true" /> : null}
          icon={<>{m?.preview ? <Square size={12} fill="currentColor" strokeWidth={0} /> : null}
            <svg viewBox="0 0 32 32" fill="none" className={m?.preview ? 'riff-mod-preview-orbit is-playing' : 'riff-mod-preview-orbit'}>
              <circle cx="12" cy="16" r="8" stroke="currentColor" strokeWidth="1.2" opacity=".4" />
              <circle cx="20" cy="16" r="8" stroke="currentColor" strokeWidth="1.2" opacity=".8" />
              <circle cx="12" cy="8" r="2" fill="currentColor" /><circle cx="20" cy="24" r="2" fill="currentColor" />
            </svg></>} />
        <InstrumentActionButton emphasis label={<>Adopt{isReverse ? <span className="riff-mod-reverse-mark" aria-hidden="true">↶</span> : null}</>}
          detail={`${format(modulationBpm(adoptDraft))} BPM`} disabled={locked||!canAdoptModulation(adoptDraft)}
          aria-label={isReverse ? 'Adopt reverse' : 'Adopt pulse'} onClick={()=>onChange(adoptModulation(adoptDraft))}
          icon={isReverse ? <Undo2 size={20} strokeWidth={1.7} /> : <ArrowRightToLine size={20} strokeWidth={1.7} />} />
      </div>
      <div className="flex min-h-5 items-center justify-between gap-2 text-[9px] text-white/40">
        <span role="status">{stage === 'original' ? 'Original audible · new pulse dimmed' : stage === 'preview' ? 'Both pulses audible' : `New pulse · reverse to ${format(nextModulationBpm(study))} BPM`}</span>
        {m?.adopted ? <button type="button" className="shrink-0 px-1 hover:text-white" aria-label="Undo modulation" onClick={()=>onChange(undoModulation(study))}>Undo</button> : null}
      </div>
      <p className="text-[9px] leading-relaxed text-white/40">{modulationSharedGridCaption(draft)}</p>
      {m?.adopted ? <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2">
        <div className="min-w-0">
          <label htmlFor={riffGridId} className="block text-[10px] text-white/65">Riff timing</label>
          <span role="status" className="font-mono text-[8px] text-sky-200">{m.riffGrid ? fitsCurrentPulse ? '● Locked to pulse' : 'Previous fitted grid' : 'Original spacing'}</span>
        </div>
        <select id={riffGridId} value={m.riffGrid?.subdivision ?? 'keep'} onChange={e=>onChange(e.target.value==='keep' ? keepModulationRiffTiming(study) : fitModulationRiff(study,Number(e.target.value)))} className="h-8 max-w-[62%] rounded-lg border border-white/10 bg-[#181b24] px-2 text-[10px] text-white/80" title="Keep the original spacing, or fit the same hits, rests and accents to the adopted pulse">
          <option value="keep">Keep timing</option>
          {modulationRiffSubdivisions.map(option=><option key={option.value} value={option.value}>Fit · {option.short}</option>)}
        </select>
      </div> : null}
    </div>
    <div data-guide="modulation-return" className="instrument-actions">
      <InstrumentActionButton density="compact" label="Original" detail="Reset tempo & timing" icon={<RotateCcw size={16} />}
        aria-label="Back to original" title="Restore the tempo, pulse and riff timing from when Modulate was opened" onClick={()=>onChange(resetModulation(study))} />
      <InstrumentActionButton density="compact" label="Exit Modulate" detail="Keep adopted tempo" icon={<LogOut size={16} />}
        aria-label="Exit Modulate" title="Leave Modulate, restore the normal riff editor and keep the adopted tempo" onClick={()=>onChange(exitModulation(study))} />
    </div>
    </fieldset>
    {transition ? <details className={foldClass}>
      <summary className="cursor-pointer px-2.5 py-2 text-[10px] text-white/65">Play transition <span className="float-right text-[9px] text-sky-200/60">{transition.stage === 4 ? 'Complete' : transition.stage !== null ? 'Playing' : 'Original → Fitted'}</span></summary>
      <div className="border-t border-white/5 p-2">
        <RiffModulationTransitionControls transition={transition} subdivision={m?.riffGrid?.subdivision}
          disabled={locked || (!m?.adopted && !canAdoptModulation(draft))} />
      </div>
    </details> : null}
    <fieldset disabled={transition?.stage != null} className="min-w-0 space-y-2 disabled:opacity-65">
    {timingControls || children ? <details className={foldClass}>
      <summary className="cursor-pointer px-2.5 py-2 text-[10px] text-white/65">Riff & bar <span className="float-right text-[9px] text-white/30">{study.riff.stepCount} steps · restart</span></summary>
      <div className="space-y-3 border-t border-white/5 p-2.5">
        {children ? <div><p className="mb-2 text-[9px] text-white/40">Riff notes</p>{children}</div> : null}
        {timingControls ? <div className={children ? 'border-t border-white/10 pt-2' : undefined}>{timingControls}</div> : null}
      </div>
    </details> : null}
    {!m?.adopted&&!canAdoptModulation(draft)&&!locked?<p className="text-[10px] text-amber-200/65">Choose a span giving 45–320 BPM.</p>:null}
    {locked?<p className="text-[10px] text-white/35">Use a single riff with Ending and Overlay off.</p>:null}
    </fieldset>
  </section>;
}
