import { useEffect, type CSSProperties, useRef, useState, type ComponentType } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, GripVertical, Layers, Minus, Play, Plus, Square, Trash2 } from 'lucide-react';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import { applyMorphBlock, morphGroupCounts } from '../lib/riffMorph';
import { arrangeMorph, cellAction, cellNotes, morphCells, morphPreset, morphPresets, validGroups, type MorphCell } from '../lib/morphCells';
import { morphSequenceDuration } from '../lib/morphSequence';
import SequenceSave, { type SequenceLibrary } from './SequenceSave';
import './MorphBlockSequencer.css';

export default function MorphBlockSequencer({study,onChange,library,restart,glyph:Glyph,fills}: {
  fills:Set<HTMLElement>;
  study: RiffCycleStudy; onChange: (study:RiffCycleStudy)=>void; library:SequenceLibrary;
  restart:()=>void; glyph:ComponentType<{groups:readonly number[]}>;
}) {
  const [editing,setEditing] = useState<number|null>(null);
  const [adding,setAdding] = useState(false);
  const [drop,setDrop] = useState<number|null>(null);
  const list = useRef<HTMLOListElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const m = study.morph;
  const active = study.playing ? m?.auto?.auditionEntry ?? (m?.auto?.enabled ? m.auto.activeEntry : undefined) : undefined;
  useEffect(() => {
    const node = fill.current;
    if (!node) return;
    fills.add(node);
    return () => { fills.delete(node); };
  }, [active,fills]);
  if (!m) return null;
  const rows = morphCells(study);
  const enabled = Boolean(m.auto?.enabled && m.auto.order?.length);
  const running = study.playing && (enabled || m.auto?.auditionEntry !== undefined);

  const notes = rows.map(row => cellNotes(row.groups));
  const cycles = rows.reduce((n,row) => n + row.repeats,0);
  const duration = morphSequenceDuration(arrangeMorph(study,rows,true));
  const last = rows[rows.length-1].groups;
  const choices = [
    {name:'Expand',groups:last.map(n=>n+1)}, {name:'Contract',groups:last.map(n=>n-1)},
    {name:'Repeat',groups:last}, {name:'Custom',groups:morphGroupCounts(study)}, {name:'Original',groups:m.groups},
  ];
  function edit(next:MorphCell[],index:number|null=null) {
    setAdding(false);
    setEditing(index);
    onChange({...arrangeMorph(study,next,enabled),playing:false});
  }
  function move(from:number,to:number) {
    const copy = [...rows];
    copy.splice(to,0,...copy.splice(from,1));
    edit(copy);
  }
  function play(index?:number) {
    setAdding(false);
    setEditing(null);
    const arranged = arrangeMorph(study,rows,index === undefined || enabled);
    const next = index === undefined ? arranged : applyMorphBlock(arranged,rows[index].groups);
    restart();
    onChange({...next,playing:true,morph:{...next.morph!,auto:{...next.morph!.auto!,auditionEntry:index}}});
  }
  return <details className="morph-block-sequence">
    <summary><Layers size={14}/>Cell sequencer<small>{rows.length} {rows.length===1?'cell':'cells'} · {enabled?'On':'Off'}</small><ChevronDown size={13}/></summary>
    <section style={{'--cell-color':study.riff.color} as CSSProperties} className="transition-seq morph-cells" aria-label="Morph sequencer">
      <div className="ts-bar">
        <div>
          <div className="ts-journey">{notes.map((n,i)=><span key={i}>{i>0 && <i>→</i>}<strong aria-current={i===active?'step':undefined}>{n}</strong></span>)}<small>notes</small></div>
          <small>{cycles} {cycles===1?'cycle':'cycles'} · {Number(duration.toFixed(1))}s</small>
        </div>
        {running ?
          <button type="button" onClick={()=>{restart();onChange({...study,playing:false});}}><Square size={12}/>Stop</button> :
          <button type="button" className="ts-play" aria-label="Play Morph sequence" onClick={()=>play()}><Play size={13}/>Play</button>}
      </div>
      <SequenceSave library={library} suggestion={'Morph · '+notes.join(' → ')}/>
      <div className="ts-presets" role="group" aria-label="Morph presets">
        {morphPresets.map(name=>{
          const preset = morphPreset(m.groups,name);
          const match = preset.length===rows.length && rows.every((row,i)=>row.groups.join()===preset[i].groups.join());
          return <button type="button" key={name} disabled={name!=='Custom' && preset.length===1}
            aria-pressed={match} onClick={()=>edit(preset,name==='Custom'?0:null)}>{name}</button>;
        })}
      </div>
      <ol ref={list}>
        {rows.map(({groups,repeats},i)=>{
          const letter = String.fromCharCode(65+i);
          const open = editing===i;
          const action = cellAction(groups,rows[i-1]?.groups ?? m.groups,m.groups);
          const patch = (fields:Partial<MorphCell>)=>edit(rows.map((row,j)=>j===i?{...row,...fields}:row),editing);
          return <li key={i} aria-current={i===active?'step':undefined} data-drop={drop===i} data-open={open}>
            <div className="mc-row">
              {i===active && <span ref={fill} aria-hidden="true" className="mc-fill"/>}
              <button type="button" className="mc-group" aria-label={'Edit cell '+letter+', '+groups.join(' – ')+', '+repeats+' cycles'} aria-expanded={open}
                onClick={()=>{setEditing(open?null:i);setAdding(false);}}>
                <Glyph groups={groups}/>
                <span className="mc-copy">
                  <span className="mc-numbers">{groups.map((n,j)=>
                    <span key={j} data-changed={i>0 && rows[i-1].groups[j]!==n}>{n}</span>)}</span>
                  <small>{letter} · {action}</small>
                </span>
                <span className="mc-repeats">{repeats}×</span>
                <ChevronDown size={12} aria-hidden/>
              </button>
              <button type="button" className="mc-audition" aria-label={'Audition cell '+letter} onClick={()=>play(i)}><Play size={14}/></button>
            </div>
            {open && <div className="mc-edit">
              <div className="mc-tools">
              <button type="button" className="ts-grip" aria-label={'Reorder cell '+letter}
                onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
                onPointerMove={e=>{
                  if(!e.currentTarget.hasPointerCapture(e.pointerId) || !list.current)return;
                  const j=Array.from(list.current.children).findIndex(item=>{
                    const bounds=item.getBoundingClientRect();
                    return bounds.top<=e.clientY && bounds.bottom>e.clientY;
                  });
                  setDrop(j<0 || j===i?null:j);
                }}
                onPointerCancel={()=>setDrop(null)}
                onPointerUp={()=>{if(drop!==null)move(i,drop);setDrop(null);}}
                title="Drag to reorder"><GripVertical size={15}/></button>
                <span>Cycles</span>
              <div className="ts-count">
                <button type="button" disabled={repeats<=1} aria-label={letter+' fewer cycles'} onClick={()=>patch({repeats:repeats-1})}><Minus size={12}/></button>
                <span>{repeats}</span>
                <button type="button" disabled={repeats>=16} aria-label={letter+' more cycles'} onClick={()=>patch({repeats:repeats+1})}><Plus size={12}/></button>
              </div>
              </div>
              <div className="mc-groups">{groups.map((value,j)=><label key={j}>Group {j+1}
                <input type="number" min={1} max={96} value={value} onFocus={e=>e.target.select()}
                  onChange={e=>{
                    const next=groups.map((n,k)=>j===k?Number(e.target.value):n);
                    if(validGroups(next))patch({groups:next});
                  }}/>
              </label>)}</div>
              <div className="ts-bar">
                <button type="button" onClick={()=>patch({groups:morphGroupCounts(study)})}>Use current</button>
                <button type="button" disabled={!i} aria-label="Move up" onClick={()=>move(i,i-1)}><ArrowUp size={13}/></button>
                <button type="button" disabled={i===rows.length-1} aria-label="Move down" onClick={()=>move(i,i+1)}><ArrowDown size={13}/></button>
                <button type="button" disabled={rows.length===1} aria-label="Delete cell" onClick={()=>edit(rows.filter((_,j)=>j!==i))}><Trash2 size={13}/></button>
              </div>
            </div>}
          </li>;
        })}
      </ol>
      <div className="ts-bar">
        <button type="button" disabled={rows.length>=16} aria-expanded={adding} onClick={()=>setAdding(!adding)}><Plus size={13}/>New cell</button>
        <button type="button" role="switch" aria-label="Enable Morph sequence" aria-checked={enabled}
          onClick={()=>{restart();onChange({...arrangeMorph(study,rows,!enabled),playing:!enabled && study.playing});}}>
          Sequence {enabled?'on':'off'}<span className="ts-switch"/>
        </button>
      </div>
      {adding && <div className="ts-choices">{choices.map(({name,groups})=>
        <button type="button" key={name} disabled={!validGroups(groups)}
          onClick={()=>edit([...rows,{groups:[...groups],repeats:2}],name==='Custom'?rows.length:null)}>{name}</button>)}</div>}
      <small>{enabled?'Export full sequence':'Export selected clip'} · Each cycle keeps the original accent timing.</small>
    </section>
  </details>;
}
