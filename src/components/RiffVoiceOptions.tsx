import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { Check, Pencil, CircleDot, Grid3X3, Pentagon, SlidersHorizontal, Trash2 } from 'lucide-react';
import { getRiffVoiceResetStart, getEffectiveRiffStepStateAtReferenceStep, getReferenceStepsPerBeat, getRiffSequenceStateAtReferenceStep,
  type RiffCycleStudy, type RiffVoiceEvent, type RiffVoiceInstrument, type RiffVoiceSurface, type RiffSequenceCellLabel } from '../lib/riffCycleStudy';
import { getInnerClockPickupSteps, type CanvasDisplaySettings } from '../lib/canvasDisplayThemes';
import { fitsGrid, grooveCell, grooveChoices, instruments, placementNames, voicePalette,
  type AccentLoop, type GridPattern, type DrumPart, type DrumPattern } from '../lib/riffVoicePalette';
import './RiffVoiceOptions.css';

const surfaces = [
  ['beat', 'Beats', CircleDot], ['reference-subdivision', 'Subs', Grid3X3], ['subdivision', 'Riff steps', Pentagon],
] as const;
const parts: DrumPart[] = ['kick','snare','tom','cymbal'];
const tint = (id: RiffVoiceInstrument) => ({'--voice':voicePalette[id].color} as CSSProperties);
function Icon({id}: {id:RiffVoiceInstrument}) {
  return <img src={`/voice-icons/${id}.png`} alt="" width="24" height="24" />;
}

interface Props {
  study: RiffCycleStudy;
  playback: RefObject<{referenceProgress:number}>;
  display: CanvasDisplaySettings;
  guitarMode: ReactNode; following: boolean; pitching:boolean; instrument:RiffVoiceInstrument;
  surface:RiffVoiceSurface; counts: Record<RiffVoiceSurface,number>;
  events:readonly RiffVoiceEvent[]; guitarControls:ReactNode; onRepeat:(instrument:RiffVoiceInstrument,beat:number,loop?:AccentLoop)=>void;
  onSelectInstrument:(instrument:RiffVoiceInstrument)=>void; onSurface:(surface:RiffVoiceSurface)=>void;
  onToggle:(surface:RiffVoiceSurface,index:number)=>void; onClose:()=>void; onClear:()=>void; onClearAll:()=>void;
  onGroove:(part:DrumPart, pattern?:DrumPattern)=>void; cells:RiffSequenceCellLabel[];
  cell?:RiffSequenceCellLabel; onCell:(label:RiffSequenceCellLabel)=>void; accentBeat:number;
}

function StepGrid({study, surface, counts, instrument, events, cell, playback, display, onToggle, loop, onLoop}:Props & {loop?:AccentLoop; onLoop?:(value:AccentLoop)=>void}) {
  const grid = useRef<HTMLDivElement>(null);
  const count = loop?.steps.length ?? counts[surface];
  const perBeat = getReferenceStepsPerBeat(study.reference);
  const bar = counts['reference-subdivision'];
  const group = !loop && surface === 'reference-subdivision' ? perBeat : 1;
  const width = Math.max(group, Math.floor(8/group)*group);
  const columns = group > 1 ? Math.min(count,width) : Math.ceil(count / Math.ceil(count/8));
  // Read the same clock as the geometry. Only the current node changes on a tick.
  useEffect(() => {
    const row = grid.current;
    if (!study.playing || !row) return;
    const pickup = getInnerClockPickupSteps(display,bar);
    let last = -1, frame = 0;
    let active:Element|undefined;
    function paint(){
      const step = Math.floor((playback.current?.referenceProgress ?? 0) - pickup);
      if (step !== last) {
        last = step;
        active?.removeAttribute('data-playing');
        const matches = !cell || getRiffSequenceStateAtReferenceStep(study,step)?.cell.label === cell;
        if (matches && step >= 0) {
          const index = loop ? (step - getRiffVoiceResetStart(study,step)) % count : surface === 'beat' ? Math.floor(step % bar / perBeat)
            : surface === 'reference-subdivision' ? step % bar
            : getEffectiveRiffStepStateAtReferenceStep(study, step).phraseIndex;
          active = row?.children[index];
          active?.setAttribute('data-playing','true');
        }
      }
      frame = requestAnimationFrame(paint);
    }
    paint();
    return () => { cancelAnimationFrame(frame); active?.removeAttribute('data-playing'); };
  },[study,bar,display,cell,perBeat,playback,surface,loop,count]);

  const notes = new Map(events.filter(e => e.instrument === instrument && e.surface === surface).map(e=>[e.index,e]));
  return <div ref={grid} className="vd-grid" style={{gridTemplateColumns:`repeat(${columns},minmax(0,1fr))`}}>
    {Array.from({length:count},(_,i)=>{
      const midi = loop ? undefined : notes.get(i)?.midiNote;
      return <button type="button" key={i} aria-label={voicePalette[instrument].name+' '+(loop?'accent':placementNames[surface])+' '+(i+1)}
        className={group>1 && i%group===0 && i%columns!==0?'vd-boundary':''}
        aria-pressed={loop ? loop.steps[i] : notes.has(i)} onClick={()=>loop
          ? onLoop?.({...loop,custom:true,steps:loop.steps.map((hit,index)=>index===i?!hit:hit)})
          : onToggle(surface,i)}>
        <span aria-hidden="true"/>{i+1}
        {midi!=null && <small>{['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi%12]}{Math.floor(midi/12)-1}</small>}
      </button>;
    })}
  </div>;
}

function makeLoop(length:number, previous?:AccentLoop):AccentLoop {
  return {custom:true, surface:previous?.surface ?? 'bar', flash:previous?.flash ?? false,
    steps:Array.from({length},(_,i)=>previous ? !!previous.steps[i] : i===0)};
}

function Grooves(props:Props) {
  const {study,cell,onGroove,instrument,events,onRepeat,accentBeat} = props;
  const groove = study.drumGrooves?.[grooveCell(study,cell)];
  const {numerator,denominator} = study.reference;
  const [editing,setEditing] = useState<RiffVoiceInstrument|null>(null);
  const labels: Partial<Record<GridPattern,string>> = {
    'Quarter notes':'♩ Quarter notes', 'Eighth notes':'♪ Eighth notes', 'Sixteenth notes':'♬ Sixteenth notes',
    'Steady pulse': numerator===4 && denominator===4 ? 'Four on the floor' : 'Steady pulse',
  };
  const rows:RiffVoiceInstrument[] = instrument==='guitar' ? ['guitar'] : parts;
  return <div className="vd-grooves">
    {rows.map(part=>{
      const pattern = part==='guitar' ? undefined : groove?.[part];
      const saved = events.filter(e=>e.instrument===part && e.surface==='beat' && e.repeatEverySteps);
      const event = pattern ? undefined : saved.find(e=>e.index===accentBeat) ?? saved[0];
      const length = event?.repeatEverySteps ?? 0;
      const loop = typeof pattern==='object' ? pattern : length && event ? {
        steps:event.repeatPattern ?? makeLoop(length).steps, surface:event.accentSurface ?? 'bar',
        flash:!!event.accentCycleFlash, custom:true
      } : undefined;
      const update = (next?:AccentLoop) => {
        if (event || part==='guitar') onRepeat(part,event?.index ?? accentBeat,next);
        else onGroove(part,next);
      };
      const name = voicePalette[part].name;
      const value = loop ? 'Custom' : typeof pattern==='string' ? pattern : '';
      if (editing===part && loop) {
        const resize = (n:number) => update(makeLoop(Math.min(100,Math.max(1,n)),loop));
        return <div key={part} className="vd-extra" style={tint(part)}>
          <div className="vd-bar vd-tuning">
            <strong>{name} · Length</strong>
            <button type="button" aria-label="Decrease length" disabled={loop.steps.length<=1} onClick={()=>resize(loop.steps.length-1)}>−</button>
            <input aria-label="Accent length" type="number" min="1" max="100" key={loop.steps.length} defaultValue={loop.steps.length}
              onBlur={e=>{if(e.target.value && Number(e.target.value)!==loop.steps.length) resize(Math.round(Number(e.target.value))); else e.target.value=String(loop.steps.length);}}
              onKeyDown={e=>{if(e.key==='Enter') e.currentTarget.blur();}}/>
            <button type="button" aria-label="Increase length" disabled={loop.steps.length>=100} onClick={()=>resize(loop.steps.length+1)}>+</button>
          </div>
          <StepGrid {...props} instrument={part} loop={loop} onLoop={update}/>
          <div className="vd-places" role="group" aria-label="Show impacts on">
            <span>Show on</span>
            {(['bar','riff'] as const).map(surface=><button key={surface} type="button" aria-pressed={loop.surface===surface}
              onClick={()=>update({...loop,surface})}>{surface==='bar'?'Bar':'Riff'}</button>)}
            <button type="button" aria-pressed={loop.flash} onClick={()=>update({...loop,flash:!loop.flash})}>Cycle flash</button>
          </div>
          <div className="vd-tools"><button type="button" onClick={()=>setEditing(null)}>Back to grooves</button></div>
        </div>;
      }
      if (editing && editing!==part) return null;
      return <div key={part} className="vd-part" style={tint(part)}>
        <Icon id={part}/>{name}
        <select aria-label={name+' groove'} value={value} onChange={e=>{
          const choice=e.target.value;
          if (choice==='Custom') {
            update(makeLoop(5));
            setEditing(part);
          } else if (!choice) update();
          else if(part!=='guitar') onGroove(part,choice as GridPattern);
        }}>
          <option value="">Manual</option>
          {part!=='guitar' && grooveChoices[part].map(pattern=>{
            const valid=fitsGrid(pattern,getReferenceStepsPerBeat(study.reference),denominator);
            return <option value={pattern} key={pattern} disabled={!valid}>
              {labels[pattern] ?? pattern}{!valid ? ' · needs another grid' : ''}
            </option>;
          })}
          <option value="Custom">{loop?'Custom · '+loop.steps.length:'Custom'}</option>
        </select>
        {loop && <button type="button" aria-label={'Edit '+name+' accents'} onClick={()=>setEditing(part)}><Pencil size={15}/></button>}
      </div>;
    })}
  </div>;
}

export default function RiffVoiceOptions(props: Props) {
  const {instrument,surface,events,guitarControls,guitarMode,following,
    onSelectInstrument,onSurface,onClose,onClear,cells,cell,onCell,pitching} = props;
  const [tool,setTool] = useState<'groove'|'clear'|null>(null);
  const lastDrum = useRef<RiffVoiceInstrument>('kick');
  const guitar = instrument === 'guitar';
  const layer = events.filter(e=>e.instrument===instrument);
  const selectedPattern = instrument==='guitar' ? undefined : props.study.drumGrooves?.[grooveCell(props.study,cell)]?.[instrument];
  const hasVoices = following || !!props.study.voiceEvents?.length ||
    Object.values(props.study.drumGrooves ?? {}).some(g => g && Object.keys(g).length > 0);
  const clearButton = <button type="button" aria-label="Clear" title="Clear voices" disabled={!hasVoices} onClick={()=>setTool('clear')}>
    <Trash2 size={13}/>Clear</button>;
  const choose = (id:RiffVoiceInstrument) => {
    setTool(null);
    if (id !== 'guitar') lastDrum.current = id;
    onSelectInstrument(id);
  };
  const hasNotes = (id:RiffVoiceInstrument) => events.some(e=>e.instrument===id) || (id==='guitar' && following);
  return <section className="voice-deck" aria-label="Voices" style={tint(instrument)}>
    <div className="vd-tabs">
      <button type="button" aria-pressed={!guitar} onClick={()=>guitar && choose(lastDrum.current)}><Icon id="snare"/>Drums{guitar && instruments.some(id=>id!=='guitar' && hasNotes(id)) && <i/>}</button>
      <button type="button" style={tint("guitar")} aria-pressed={guitar} onClick={()=>{
        if (!guitar) {lastDrum.current = instrument; choose('guitar');}
      }}><Icon id="guitar"/>Guitar{hasNotes('guitar') && <i/>}</button>
      {cell && <select aria-label="Edit cell" value={cell} onChange={e=>{setTool(null);onCell(e.target.value as RiffSequenceCellLabel);}}>
        {cells.map(c=><option key={c} value={c}>Cell {c}</option>)}</select>}
      <button type="button" onClick={onClose}><Check size={14}/>Done</button>
    </div>
    {tool==='clear' ? <div className="vd-extra">
      <p>Clear all voices across every cell? Your riff stays intact.</p>
      <div className="vd-tools">
        <button type="button" onClick={()=>setTool(null)}>Cancel</button>
        {layer.length > 0 && !(guitar && following) &&
          <button type="button" onClick={()=>{onClear();setTool(null);}}>{voicePalette[instrument].name} only{cell?' · '+cell:''}</button>}
        <button type="button" style={{color:'#ff9183'}} onClick={()=>{props.onClearAll();setTool(null);}}>Clear all voices</button>
      </div>
    </div> : <>
    {!guitar && tool!=='groove' && <div className="vd-pads" role="group" aria-label="Choose a drum">
      {instruments.filter(id=>id!=='guitar').map(id=>
        <button key={id} type="button" data-voice-picker style={tint(id)} aria-pressed={id===instrument} onClick={()=>choose(id)}>
          <Icon id={id}/>{voicePalette[id].name}{hasNotes(id) && <i/>}
        </button>)}
    </div>}
    {guitar && tool!=='groove' && (pitching ? guitarControls : guitarMode)}
    {!(guitar && following) && <>
      {tool==='groove' ? <Grooves {...props}/> : typeof selectedPattern==='object' && instrument!=='guitar' ? <>
        <p>{voicePalette[instrument].name} · {selectedPattern.steps.length} grid steps</p>
        <StepGrid {...props} loop={selectedPattern} onLoop={loop=>props.onGroove(instrument,loop)}/>
      </> : <>
        <div className="vd-places vd-surfaces" role="group" aria-label="Place notes on">
          {surfaces.map(([key,label,Glyph])=>
            <button key={key} type="button" aria-label={placementNames[key]} aria-pressed={surface===key}
              onClick={()=>{setTool(null);onSurface(key);}}>
              <Glyph size={14}/>{label}{layer.some(e=>e.surface===key) && <i/>}
            </button>)}
        </div>
        <StepGrid key={surface+instrument+(cell??'')} {...props}/>
      </>}
      {!pitching && <div className="vd-tools">
        <button type="button" aria-expanded={tool==='groove'} onClick={()=>setTool(tool==='groove'?null:'groove')}>
          <SlidersHorizontal size={14}/>{tool==='groove'?'Edit steps':'Grooves'}</button>
        {tool!=='groove' && guitar && guitarControls}
        {!guitar && clearButton}
      </div>}
    </>}
    </>}
  </section>;
}
