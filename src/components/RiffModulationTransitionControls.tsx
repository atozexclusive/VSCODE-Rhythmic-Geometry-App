import { useModulationTransitionStage, type ModulationTransitionStatus } from '../hooks/useModulationTransitionStage';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import { Play, Square, Check, RotateCcw } from 'lucide-react';
import InstrumentActionButton from './InstrumentActionButton';
import { modulationRiffSubdivisions } from '../lib/riffModulation';
import { MODULATION_TRANSITION_STAGES } from '../lib/riffModulationTransition';

export type ModulationTransitionControls = ModulationTransitionStatus & {
  getStudy: () => RiffCycleStudy;
  stage: number | null;
  play: (subdivision: number) => void;
  stop: () => void;
  keep: () => void;
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  subdivision: number;
  setSubdivision: (subdivision: number) => void;
  repetitions: number[];
  setRepetitions: (index: number, count: number) => void;
};

export default function RiffModulationTransitionControls({ transition, subdivision = 16, disabled }: {
  transition: ModulationTransitionControls; subdivision?: number; disabled: boolean;
}) {
  const fit = transition.subdivision ?? subdivision;
  const stage = useModulationTransitionStage(transition);
  const { play, stop, keep } = transition;
  const running = stage !== null && stage < MODULATION_TRANSITION_STAGES.length;
  const complete = stage === MODULATION_TRANSITION_STAGES.length;
  return <section aria-label="Modulation transition" className="space-y-2 rounded-xl border border-sky-300/15 bg-sky-300/[.025] p-2">
    <fieldset disabled={running} className="space-y-1.5 disabled:opacity-50">
      <legend className="mb-1 text-[10px] text-white/65">Repetitions · full shape cycles</legend>
      {MODULATION_TRANSITION_STAGES.map((label, index) => <label key={label} className="flex items-center justify-between gap-2 text-[10px] text-white/65">
        <span>{index + 1}. {label}</span>
        <input type="number" min={1} max={32} aria-label={`${label} repetitions`} value={transition.repetitions[index]}
          onChange={event => transition.setRepetitions(index, Number(event.target.value))}
          className="h-7 w-14 rounded-md border border-white/15 bg-[#181b24] px-1 text-center text-sky-200" />
      </label>)}
    </fieldset>
    {stage === null ? <>
      <div className="instrument-actions !grid-cols-1">
        <InstrumentActionButton density="compact" label="Play transition" detail="Main → Both → New → Adopt Tempo" accent="#7dd3fc"
          aria-label="Play modulation transition" disabled={disabled} onClick={() => play(fit)} icon={<Play size={17} />} />
      </div>
      <div className="flex items-center justify-between gap-2 text-[9px] text-white/40">
        <span>Each part finishes at the top of its shape</span>
        <select aria-label="Transition final riff subdivision" value={fit} onChange={event => transition.setSubdivision(Number(event.target.value))}
          className="min-w-0 rounded-md border border-white/10 bg-[#181b24] px-1 py-1 text-[9px] text-sky-200/80">
          {modulationRiffSubdivisions.map(option => <option key={option.value} value={option.value}>Fit · {option.short}</option>)}
        </select>
      </div>
    </> : <>
      <div role="status" className="text-[10px] text-sky-200">{complete ? 'Transition complete' : `Playing · ${MODULATION_TRANSITION_STAGES[stage]}`}</div>
      <ol aria-label="Transition stages" className="grid grid-cols-3 gap-1">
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
