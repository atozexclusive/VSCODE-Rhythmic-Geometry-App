import NoteValueGlyph from './NoteValueGlyph';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem} from './ui/dropdown-menu';
import { useEffect, useId, type ReactNode } from 'react';
import { ArrowRightToLine, Check, Repeat2, Square, RotateCcw, LogOut, CircleHelp, ChevronDown } from 'lucide-react';
import './RiffModulationControls.css';
import InstrumentActionButton from './InstrumentActionButton';
import RiffModulationTransitionControls, { type ModulationTransitionControls } from './RiffModulationTransitionControls';
import { RIFF_MAX_STEP_COUNT, type RiffCycleStudy } from '../lib/riffCycleStudy';
import { switchModulationPulse, toggleModulationPreview, modulationActionBpm, modulationGroupingCount, nextModulationProposal, canAdoptModulation, chooseModulationSpan, modulationPlaybackStage, exitModulation, chooseModulationRiffSubdivision, keepModulationRiffTiming, modulationRiffSubdivisions, resetModulation, chooseModulationSteps, modulationNoteName, modulationNoteEquation, normalizeModulationBeat } from '../lib/riffModulation';
import { StudyShellButton } from './StudyInstrumentShell';

export default function RiffModulationControls({ study, onChange, children, onOpenGuide, transition }: { study: RiffCycleStudy; onChange: (study: RiffCycleStudy) => void; children?: ReactNode; onOpenGuide?: () => void; transition?: ModulationTransitionControls }) {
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
  const proposal = draft;
  const bpm = m?.adopted ? study.reference.bpm : modulationActionBpm(proposal);
  const stage = modulationPlaybackStage(draft);
  const fitsCurrentPulse = Boolean(m?.riffGrid && Math.abs(m.riffGrid.stepSteps - m.pulseSteps * 4 / m.riffGrid.subdivision) < 1e-8);
  const locked = study.riffSequenceEnabled || study.landingEditEnabled || study.overlay.enabled;
  const stepCount = modulationGroupingCount(proposal);
  const currentGrid = {subdivision:m?.groupingSubdivision ?? study.reference.subdivision};
  const stepLabel = modulationNoteName(currentGrid.subdivision,stepCount);
  const format = (n: number) => Number(n.toFixed(2)).toString();

  const needsChoice = Boolean(m?.adopted);
  const adoptDraft = proposal;
  const foldClass = 'group overflow-hidden rounded-xl border border-white/10 bg-white/[0.025]';
  return <section aria-label="Modulate editor" data-guide="modulation-overview" className="space-y-2 text-[11px]">
    <fieldset disabled={transition?.stage != null} className="min-w-0 space-y-2 disabled:opacity-65">
    <div className="space-y-2 rounded-xl border border-sky-400/20 bg-gradient-to-br from-sky-400/[0.07] to-[#111116]/70 p-2.5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-3 gap-y-1.5">
        <div className="col-span-2 flex flex-wrap items-center justify-between gap-1.5">
          <p className="text-[9px] font-medium leading-normal tracking-[0.02em] text-white/55">{needsChoice ? 'Change grouping or subdivision, or repeat' : 'Choose your new pulse'}</p>
          {needsChoice ? <button type="button" disabled={locked} onClick={()=>onChange(nextModulationProposal(study))} title="Use the current pulse as the reference and repeat this modulation" className="inline-flex min-h-7 items-center gap-1.5 rounded-lg border border-sky-300/20 bg-sky-300/[0.05] px-2 text-[9px] text-sky-200 hover:bg-sky-300/10 disabled:opacity-35"><Repeat2 size={12}/>Same modulation</button> : null}
        </div>
        {onOpenGuide ? <button type="button" onClick={onOpenGuide} aria-label="Open Modulation guide" title="Modulation guide" className="col-start-3 row-span-2 row-start-1 inline-flex h-7 w-7 self-center items-center justify-center rounded-lg border border-sky-300/20 text-sky-200/75"><CircleHelp size={15}/></button> : null}
        <span className="min-w-0 text-[11px] leading-normal text-sky-200" title="These notes on the current grid become one new beat">{modulationNoteEquation(proposal)}</span>
        <output aria-live="polite" className="whitespace-nowrap font-mono text-[13px] leading-snug text-sky-200">{format(study.reference.bpm)} → {format(bpm)}<span className="ml-1 text-[8px] text-white/35">BPM</span></output>
      </div>
      <div data-guide="modulation-grouping" className="flex items-center gap-1.5">
        <StudyShellButton size="square" className="!h-8 !w-8 !rounded-lg" aria-label="Decrease modulation grouping" disabled={locked||stepCount<=1} onClick={()=>onChange(chooseModulationSteps(proposal,Math.max(1,Math.floor(stepCount-1e-8))))}>−</StudyShellButton>
        <span className="flex min-h-8 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg border border-sky-300/20 bg-sky-300/[0.06] px-3 py-1 text-center font-mono text-[12px] text-sky-200" aria-label="Grouping in current grid steps" title="Steps on the current pulse grid">{format(stepCount)} <span className="text-[9px] text-white/55">{stepLabel}</span></span>
        <StudyShellButton size="square" className="!h-8 !w-8 !rounded-lg" aria-label="Increase modulation grouping" disabled={locked||stepCount>=RIFF_MAX_STEP_COUNT} onClick={()=>onChange(chooseModulationSteps(proposal,Math.min(RIFF_MAX_STEP_COUNT,Math.ceil(stepCount+1e-8))))}>+</StudyShellButton>

      </div>
      {m ? <div className="riff-mod-timing">
        <div className="min-w-0">
          <label htmlFor={riffGridId} className="block text-[10px] text-white/65">Riff subdivision</label>
          <span role="status" className="font-mono text-[8px] text-sky-200">{m.riffGrid ? (!m.adopted || fitsCurrentPulse) ? '● Locked to pulse' : 'Previous fitted grid' : m.keepRiffTiming ? 'Notes stay where they are' : 'Fits to the new pulse'}</span>
        </div>
        <DropdownMenu><DropdownMenuTrigger asChild>
          <button id={riffGridId} type="button" aria-label="Riff subdivision" className="riff-timing-choice flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#181b24] px-2 text-[10px] text-white/80">
            {!m.keepRiffTiming?<NoteValueGlyph subdivision={m.riffGrid?.subdivision ?? 16}/>:null}
            <span>{m.keepRiffTiming?'Keep existing timing':modulationRiffSubdivisions.find(option=>option.value===(m.riffGrid?.subdivision ?? 16))?.label}</span><ChevronDown size={12} className="ml-auto shrink-0"/>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="z-[190] min-w-48 rounded-xl border-white/15 bg-[#181b24] p-1 text-white">
          <DropdownMenuItem className="min-h-8 gap-2 text-[11px] focus:bg-white/10" onSelect={()=>onChange(keepModulationRiffTiming(study))}>Keep existing timing</DropdownMenuItem>
          {modulationRiffSubdivisions.map(option=><DropdownMenuItem key={option.value} className="min-h-8 gap-2 text-[11px] focus:bg-white/10" onSelect={()=>onChange(chooseModulationRiffSubdivision(study,option.value))}><NoteValueGlyph subdivision={option.value}/>{option.label}</DropdownMenuItem>)}
        </DropdownMenuContent></DropdownMenu>

      </div> : null}
      <div data-guide="modulation-listen" className="instrument-actions">
        <InstrumentActionButton label={m?.preview ? 'Stop preview' : 'Preview'} detail={m?.preview ? 'Return to current pulse' : 'Hear both pulses'}
          disabled={locked || needsChoice} active={Boolean(m?.preview)} aria-label={m?.preview ? 'Stop preview' : 'Preview new pulse'}
          onClick={()=>onChange(toggleModulationPreview(proposal))}
          indicator={m?.preview ? <span className="riff-mod-live-dot" aria-hidden="true" /> : null}
          icon={<>{m?.preview ? <Square size={12} fill="currentColor" strokeWidth={0} /> : null}
            <svg viewBox="0 0 32 32" fill="none" className={m?.preview ? 'riff-mod-preview-orbit is-playing' : 'riff-mod-preview-orbit'}>
              <circle cx="12" cy="16" r="8" stroke="currentColor" strokeWidth="1.2" opacity=".4" />
              <circle cx="20" cy="16" r="8" stroke="currentColor" strokeWidth="1.2" opacity=".8" />
              <circle cx="12" cy="8" r="2" fill="currentColor" /><circle cx="20" cy="24" r="2" fill="currentColor" />
            </svg></>} />
        <InstrumentActionButton label={needsChoice ? 'Adopted' : 'Adopt'}
          detail={needsChoice ? `${format(study.reference.bpm)} BPM` : `Use ${format(modulationActionBpm(adoptDraft))} BPM`} disabled={locked || needsChoice || !canAdoptModulation(adoptDraft)}
          aria-label={needsChoice ? 'Pulse adopted' : 'Adopt pulse'} onClick={()=>onChange(switchModulationPulse(adoptDraft))}
          icon={needsChoice ? <Check size={20} strokeWidth={1.7} /> : <ArrowRightToLine size={20} strokeWidth={1.7} />} />
      </div>
    <div data-guide="modulation-return" className="instrument-actions">
      <InstrumentActionButton density="compact" label="Original" detail="Reset tempo & timing" icon={<RotateCcw size={16} />}
        aria-label="Back to original" title="Restore the tempo, pulse and riff timing from when Modulate was opened" onClick={()=>onChange(resetModulation(study))} />
      <InstrumentActionButton density="compact" label="Exit Modulate" detail="Keep adopted tempo" icon={<LogOut size={16} />}
        aria-label="Exit Modulate" title="Leave Modulate, restore the normal riff editor and keep the adopted tempo" onClick={()=>onChange(exitModulation(study))} />
    </div>
      <span className="sr-only" role="status">{stage === 'original' ? 'Original pulse' : stage === 'preview' ? 'Both pulses audible' : 'New pulse adopted'}</span>

    </div>
    </fieldset>
    {study.riff.resetMode !== 'free' ? <p className="px-1 text-[9px] text-white/40">Bar restart paused in Modulate</p> : null}
    {transition ? <details className={foldClass}>
      <summary className="cursor-pointer px-2.5 py-2 text-[10px] text-white/65">Play transition <span className="float-right text-[9px] text-sky-200/60">{transition.stage === 4 ? 'Complete' : transition.stage !== null ? 'Playing' : 'Original → Fitted'}</span></summary>
      <div className="border-t border-white/5 p-2">
        <RiffModulationTransitionControls transition={transition} subdivision={m?.riffGrid?.subdivision}
          disabled={locked || (!m?.adopted && !canAdoptModulation(draft))} />
      </div>
    </details> : null}
    <fieldset disabled={transition?.stage != null} className="min-w-0 space-y-2 disabled:opacity-65">
    {children ? <details className={foldClass}>
      <summary className="cursor-pointer px-2.5 py-2 text-[10px] text-white/65">Riff notes <span className="float-right text-[9px] text-white/30">{study.riff.stepCount} steps · Free running</span></summary>
      <div className="space-y-3 border-t border-white/5 p-2.5">
        {children ? <div><p className="mb-2 text-[9px] text-white/40">Riff notes</p>{children}</div> : null}
      </div>
    </details> : null}
    {!m?.adopted&&!canAdoptModulation(draft)&&!locked?<p className="text-[10px] text-amber-200/65">Choose a span giving 45–320 BPM.</p>:null}
    {locked?<p className="text-[10px] text-white/35">Use a single riff with Ending and Overlay off.</p>:null}
    </fieldset>
  </section>;
}
