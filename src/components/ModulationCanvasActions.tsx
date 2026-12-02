import { ArrowRightToLine, CircleDot, Square, Check, SlidersHorizontal, Repeat2 } from 'lucide-react';
import { RIFF_MAX_STEP_COUNT, type RiffCycleStudy } from '../lib/riffCycleStudy';
import { switchModulationPulse, toggleModulationPreview, canAdoptModulation, modulationActionBpm, modulationGroupingCount, nextModulationProposal, modulationRiffSubdivisions, chooseModulationRiffSubdivision, chooseModulationSteps } from '../lib/riffModulation';

import { Popover, PopoverTrigger, PopoverContent } from './ui/popover';
import StepCountControl from './StepCountControl';
import NoteValueGlyph from './NoteValueGlyph';

export default function ModulationCanvasActions({ study, onChange, disabled = false }: {
  study: RiffCycleStudy; onChange: (study: RiffCycleStudy) => void; disabled?: boolean;
}) {
  const m = study.modulation;
  if (!m) return null;
  const proposal = study;
  const locked = disabled || study.riffSequenceEnabled || study.landingEditEnabled || study.overlay.enabled;
  const needsChoice = m.adopted;
  const count = modulationGroupingCount(study);
  const subdivision = m.keepRiffTiming ? (m.groupingSubdivision ?? study.reference.subdivision) : (m.riffGrid?.subdivision ?? m.groupingSubdivision ?? study.reference.subdivision);
  const buttonClass = 'flex h-9 min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-0.5 text-[9px] transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-35';
  return <div role="group" aria-label="Canvas modulation controls" className="flex items-center gap-0.5 rounded-full border border-white/[0.08] bg-[#17171e]/75 p-0.5 text-white/65 backdrop-blur-md">
    <Popover>
      <PopoverTrigger asChild><button type="button" disabled={locked} aria-label="Edit" title="Edit" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sky-300 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-35">
        <SlidersHorizontal size={14} />
      </button></PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={7} aria-label="Edit" className="z-[190] w-[250px] max-w-[calc(100vw-24px)] rounded-2xl border-white/15 bg-[#17171e]/95 p-3 text-white shadow-xl backdrop-blur-xl">
        <fieldset disabled={locked} className="space-y-3">
          <legend className="mb-2 text-[10px] font-medium text-sky-200">Edit pulse</legend>
          <StepCountControl value={count} color="#7dd3fc" label="Notes" unit="notes" min={1} max={RIFF_MAX_STEP_COUNT} onChange={value=>onChange(chooseModulationSteps(study,value))}/>
          <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-2 text-sky-200">
            <NoteValueGlyph subdivision={subdivision}/>
            <select aria-label="Modulation subdivision" value={subdivision} onChange={event=>onChange(chooseModulationRiffSubdivision(study,Number(event.target.value)))} className="h-9 min-w-0 flex-1 bg-transparent text-[11px] text-white/80 outline-none">
              {modulationRiffSubdivisions.map(option=><option key={option.value} value={option.value} className="bg-[#17171e]">{option.label}</option>)}
            </select>
          </label>
          {needsChoice ? <button type="button" onClick={()=>onChange(nextModulationProposal(study))} className="flex min-h-8 w-full items-center justify-center gap-2 rounded-lg border border-sky-300/20 bg-sky-300/[0.05] px-2 text-[11px] text-sky-200 hover:bg-sky-300/10"><Repeat2 size={14}/>Same modulation</button> : null}
        </fieldset>
      </PopoverContent>
    </Popover>
    <div role="group" aria-label="Canvas modulation actions" className="flex w-[118px] items-center gap-0.5">
    <button type="button" className={buttonClass} aria-label={m.preview ? 'Stop preview' : 'Preview both pulses'} aria-pressed={m.preview} disabled={locked || needsChoice}
      title={needsChoice ? 'Change grouping or subdivision in Modulate to preview again' : m.preview ? 'Return to current pulse' : 'Hear both pulses'}
      onClick={() => onChange(toggleModulationPreview(proposal))}>
      {m.preview ? <Square size={12} className="text-sky-300" /> : <CircleDot size={12} className="text-sky-300" />}Preview
    </button>
    <span className="h-4 w-px bg-white/10" aria-hidden="true" />
    <button type="button" className={buttonClass} disabled={locked || needsChoice || !canAdoptModulation(proposal)}
      title={needsChoice ? 'Adopted · change grouping or subdivision to modulate again' : `Use ${Number(modulationActionBpm(proposal).toFixed(2))} BPM`}
      onClick={() => onChange(switchModulationPulse(proposal))}>
      {needsChoice ? <Check size={12} className="text-sky-300" /> : <ArrowRightToLine size={12} className="text-sky-300" />}{needsChoice ? 'Adopted' : 'Adopt'}
    </button>
    </div>
  </div>;
}
