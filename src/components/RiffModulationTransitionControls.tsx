import { useState } from 'react';
import { Play, Square, Check, RotateCcw } from 'lucide-react';
import InstrumentActionButton from './InstrumentActionButton';
import { modulationRiffSubdivisions } from '../lib/riffModulation';
import { MODULATION_TRANSITION_STAGES } from '../lib/riffModulationTransition';

export type ModulationTransitionControls = {
  stage: number | null;
  play: (subdivision: number) => void;
  stop: () => void;
  keep: () => void;
};

export default function RiffModulationTransitionControls({ transition, subdivision = 16, disabled }: {
  transition: ModulationTransitionControls; subdivision?: number; disabled: boolean;
}) {
  const [selectedFit, setFit] = useState<number | null>(null);
  const fit = selectedFit ?? subdivision;
  const { stage, play, stop, keep } = transition;
  const running = stage !== null && stage < 4;
  const complete = stage === 4;
  return <section aria-label="Modulation transition" className="space-y-2 rounded-xl border border-sky-300/15 bg-sky-300/[.025] p-2">
    {stage === null ? <>
      <div className="instrument-actions !grid-cols-1">
        <InstrumentActionButton density="compact" label="Play transition" detail="Original → Overlap → Imply → Adopt Tempo" accent="#7dd3fc"
          aria-label="Play modulation transition" disabled={disabled} onClick={() => play(fit)} icon={<Play size={17} />} />
      </div>
      <div className="flex items-center justify-between gap-2 text-[9px] text-white/40">
        <span>4 complete shared cycles per stage</span>
        <select aria-label="Transition final riff subdivision" value={fit} onChange={event => setFit(Number(event.target.value))}
          className="min-w-0 rounded-md border border-white/10 bg-[#181b24] px-1 py-1 text-[9px] text-sky-200/80">
          {modulationRiffSubdivisions.map(option => <option key={option.value} value={option.value}>Fit · {option.short}</option>)}
        </select>
      </div>
    </> : <>
      <div role="status" className="text-[10px] text-sky-200">{complete ? 'Transition complete' : `Playing · ${MODULATION_TRANSITION_STAGES[stage]}`}</div>
      <ol aria-label="Transition stages" className="grid grid-cols-4 gap-1">
        {MODULATION_TRANSITION_STAGES.map((label,index) => <li key={label} aria-current={stage === index ? 'step' : undefined}
          className="rounded-md border border-white/10 px-1 py-1.5 text-center text-[8px] text-white/35 aria-[current=step]:border-sky-300/50 aria-[current=step]:bg-sky-300/10 aria-[current=step]:text-sky-200"
          style={stage > index ? { color:'#7dd3fc', borderColor:'#7dd3fc30' } : undefined}>{label}</li>)}
      </ol>
      <div className={`instrument-actions ${running ? '!grid-cols-1' : ''}`}>
        {running ? <InstrumentActionButton density="compact" label="Stop transition" detail="Restore starting setup" accent="#7dd3fc" icon={<Square size={14} />} onClick={stop} /> : <>
          <InstrumentActionButton density="compact" label="Replay" accent="#7dd3fc" icon={<RotateCcw size={16} />} onClick={() => play(fit)} />
          <InstrumentActionButton density="compact" label="Keep result" accent="#7dd3fc" emphasis icon={<Check size={16} />} onClick={keep} />
        </>}
      </div>
      {complete ? <button type="button" className="w-full py-1 text-[9px] text-white/50 hover:text-white" onClick={stop}>Restore starting setup</button> : null}
    </>}
  </section>;
}
