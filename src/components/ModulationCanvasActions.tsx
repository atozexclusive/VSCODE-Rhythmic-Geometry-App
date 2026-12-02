import { ArrowRightToLine, CircleDot, Square, Check } from 'lucide-react';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import { switchModulationPulse, toggleModulationPreview, canAdoptModulation, modulationActionBpm } from '../lib/riffModulation';

export default function ModulationCanvasActions({ study, onChange, disabled = false }: {
  study: RiffCycleStudy; onChange: (study: RiffCycleStudy) => void; disabled?: boolean;
}) {
  const m = study.modulation;
  if (!m) return null;
  const proposal = study;
  const locked = disabled || study.riffSequenceEnabled || study.landingEditEnabled || study.overlay.enabled;
  const needsChoice = m.adopted;
  const buttonClass = 'flex h-9 min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-0.5 text-[9px] transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-35';
  return <div role="group" aria-label="Canvas modulation actions" className="flex w-[118px] items-center gap-0.5 rounded-full border border-white/[0.08] bg-[#17171e]/75 p-0.5 text-white/65 backdrop-blur-md">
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
  </div>;
}
