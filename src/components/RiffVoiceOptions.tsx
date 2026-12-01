import { useEffect, useRef, type ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import type { RiffVoiceEvent, RiffVoiceId, RiffVoiceInstrument } from '../lib/riffCycleStudy';
import InstrumentActionButton from './InstrumentActionButton';

type EditorVoice = 'riff' | RiffVoiceId;
const drumInstruments = ['snare', 'tom', 'kick', 'cymbal'] as const;

function VoiceIcon({ instrument }: { instrument: RiffVoiceInstrument }) {
  return <img src={`/voice-icons/${instrument}.png`} alt="" aria-hidden="true" className="h-5 w-5 object-contain" />;
}

export default function RiffVoiceOptions({ voice, instrument, scope, beatCount, events, guitarControls, accentControls,
  onSelectVoice, onSelectInstrument, onToggleBeat, onClose }: {
  voice: EditorVoice;
  instrument: RiffVoiceInstrument;
  scope: string;
  beatCount: number;
  events: readonly RiffVoiceEvent[];
  guitarControls?: ReactNode;
  accentControls?: ReactNode;
  onSelectVoice: (voice: EditorVoice) => void;
  onSelectInstrument: (instrument: RiffVoiceInstrument) => void;
  onToggleBeat: (index: number) => void;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  // Bring the newly opened options into view within the editor's scroll area.
  useEffect(() => {
    panelRef.current?.querySelector<HTMLButtonElement>('[data-voice-picker][aria-pressed="true"]')?.focus();
  }, []);
  const activeInstrument = voice === 'guitar' ? 'guitar' : instrument;
  return <section ref={panelRef} aria-label="Voice options" className="space-y-2 rounded-xl border border-violet-300/20 bg-violet-300/[0.035] p-2.5">
    <div className="flex items-center justify-between gap-2">
      <div><h3 className="text-[11px] text-violet-100">Voices</h3><p className="text-[9px] text-white/40">{scope} · layered instruments</p></div>
      <button type="button" onClick={onClose} aria-label="Close voices" title="Return to riff notes; existing voice layers keep playing"
        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.025] px-2 text-[9px] text-white/65 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-sky-300">
        <LogOut size={13} aria-hidden="true" />Done
      </button>
    </div>
    <div className="instrument-actions !grid-cols-3" role="group" aria-label="Choose voice layer">
      <InstrumentActionButton density="compact" label="Riff" accent="#FFD166" active={voice==='riff'} aria-label="Edit riff voice" data-voice-picker
        icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M4 17L12 6L20 15Z" stroke="currentColor" strokeWidth="1.4" /><circle cx="4" cy="17" r="2" fill="currentColor" /><circle cx="12" cy="6" r="2" fill="currentColor" /><circle cx="20" cy="15" r="2" fill="currentColor" /></svg>}
        onClick={()=>onSelectVoice('riff')} />
      <InstrumentActionButton density="compact" label="Drums" accent="#B6A0FF" active={voice==='drums'} aria-label="Edit drums voice" data-voice-picker
        icon={<VoiceIcon instrument="snare" />} onClick={()=>onSelectVoice('drums')} />
      <InstrumentActionButton density="compact" label="Guitar" accent="#72E6B1" active={voice==='guitar'} aria-label="Edit guitar voice" data-voice-picker
        icon={<VoiceIcon instrument="guitar" />} onClick={()=>onSelectVoice('guitar')} />
    </div>
    {voice==='drums' ? <div className="grid grid-cols-4 gap-1" role="group" aria-label="Drum instrument">
      {drumInstruments.map(drum=><button key={drum} type="button" aria-label={`Select ${drum}`} aria-pressed={instrument===drum}
        onClick={()=>onSelectInstrument(drum)} className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/[0.025] text-[8px] capitalize text-white/50 hover:bg-white/5 aria-pressed:border-violet-300/45 aria-pressed:bg-violet-300/10 aria-pressed:text-violet-100 focus-visible:outline-2 focus-visible:outline-sky-300">
        <VoiceIcon instrument={drum} />{drum}
      </button>)}
    </div> : null}
    {voice==='guitar' ? guitarControls : null}
    {voice!=='riff' ? <div className="space-y-1.5 border-t border-white/10 pt-2">
      <p className="text-[9px] text-white/50">Meter beats</p>
      <div role="group" aria-label="Voice meter beats" className="grid gap-1" style={{gridTemplateColumns:`repeat(${Math.min(8,beatCount)},minmax(0,1fr))`}}>
        {Array.from({length:beatCount},(_,index)=>{
          const active=events.some(event=>event.voice===voice && event.instrument===activeInstrument && event.surface==='beat' && event.index===index);
          return <button key={index} type="button" aria-label={`Toggle ${activeInstrument} beat ${index+1}`} aria-pressed={active}
            onClick={()=>onToggleBeat(index)} className="flex min-h-9 items-center justify-center gap-1 rounded-lg border border-white/10 text-[10px] text-white/45 hover:bg-white/5 aria-pressed:border-violet-300/40 aria-pressed:bg-violet-300/10 aria-pressed:text-violet-100 focus-visible:outline-2 focus-visible:outline-sky-300">
            {active ? <VoiceIcon instrument={activeInstrument} /> : null}{index+1}
          </button>;
        })}
      </div>
      {accentControls}
    </div> : null}
    <p className="text-[9px] leading-relaxed text-white/45">{voice==='riff' ? 'Choose a voice, then tap the steps below to place its notes.' : `The steps below now edit ${activeInstrument}. Riff notes stay in their own layer.`}</p>
  </section>;
}
