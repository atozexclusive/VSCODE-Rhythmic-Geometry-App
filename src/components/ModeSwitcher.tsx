import type { CSSProperties } from 'react';
import './ModeSwitcher.css';
const modes = [
  {id:'orbital',name:'Orbit',hint:'Build polymeters',color:'#72F1B8',points:'25,6 43,20 36,42 13,42 6,20'},
  {id:'polyrhythm-study',name:'Study',hint:'Explore polyrhythms',color:'#7dd3fc',points:'25,6 44,39 6,39'},
  {id:'riff-cycle-study',name:'Riff',hint:'Create riffs',color:'#ffd166',points:'25,6 44,25 25,44 6,25'},
] as const;
export default function ModeSwitcher({value,onChange,guideTarget}:{value:string;onChange:(value: typeof modes[number]['id'])=>void;guideTarget:string}) {
  return <section className="mode-switcher" data-guide={guideTarget} aria-label="Instrument modes">
    <div className="mode-switcher-heading"><span>Instrument modes</span><small>Choose your workspace</small></div>
    <div className="mode-switcher-options">{modes.map(mode=><button key={mode.id} type="button" aria-pressed={value===mode.id} onClick={()=>onChange(mode.id)} style={{'--mode-color':mode.color} as CSSProperties}>
      <ModeIcon mode={mode.id} />
      <strong>{mode.name}</strong><small>{mode.hint}</small><span className="mode-switcher-indicator"/>
    </button>)}</div>
  </section>;
}

export function ModeIcon({ mode }: { mode: typeof modes[number]["id"] }) {
  return (
    <svg viewBox="0 0 50 50" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
      {mode === 'orbital' ? <>
        <circle cx="25" cy="25" r="19" opacity=".6"/><circle cx="25" cy="25" r="11" opacity=".4"/>
        <circle cx="25" cy="6" r="3" fill="currentColor" stroke="none"/><circle cx="36" cy="25" r="2.5" fill="currentColor" stroke="none"/><circle cx="25" cy="25" r="2" fill="currentColor" stroke="none"/>
      </> : mode === 'polyrhythm-study' ? <>
        <circle cx="25" cy="25" r="20" opacity=".18"/>
        <polygon points="25,5 42,35 8,35" fill="currentColor" fillOpacity=".05"/>
        <polygon points="25,11 39,25 25,39 11,25" opacity=".5"/>
        <circle cx="25" cy="5" r="2.5" fill="currentColor" stroke="none"/><circle cx="42" cy="35" r="2.5" fill="currentColor" stroke="none"/><circle cx="8" cy="35" r="2.5" fill="currentColor" stroke="none"/>
      </> : <>
        <circle cx="25" cy="25" r="19" opacity=".25"/>
        <polygon points="25,6 43.5,29 10,37" fill="currentColor" fillOpacity=".1"/>
        <g fill="currentColor" stroke="none"><circle cx="25" cy="6" r="3"/><circle cx="40" cy="13" r="1.5" opacity=".45"/><circle cx="43.5" cy="29" r="3"/><circle cx="33" cy="42" r="1.5" opacity=".45"/><circle cx="17" cy="42" r="1.5" opacity=".45"/><circle cx="10" cy="37" r="3"/><circle cx="7" cy="20" r="1.5" opacity=".45"/></g>
      </>}
    </svg>
  );
}
