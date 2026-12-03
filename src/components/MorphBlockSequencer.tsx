import { morphSequenceDuration } from '../lib/morphSequence';
import {useState,type CSSProperties} from 'react';
import {Plus, Trash2, Layers, Play, Square, ArrowLeft, ArrowRight} from 'lucide-react';
import type {RiffCycleStudy} from '../lib/riffCycleStudy';
import {applyMorphBlock,morphGroupCounts,type MorphBlock,type MorphBlockEntry} from '../lib/riffMorph';
import './MorphBlockSequencer.css';
const colors=['#ffd166','#7dd3fc','#b6a0ff','#72f1b8','#ff88c2','#ffa66b'];
export default function MorphBlockSequencer({study,onChange}:{study:RiffCycleStudy;onChange:(study:RiffCycleStudy)=>void}){
 const [selected,setSelected]=useState('A');
 const m=study.morph;
 if(!m)return null;
 const a=m.auto;
 const blocks:MorphBlock[]=a?.blocks ?? [{id:'A',groups:morphGroupCounts(study)}];
 const order:MorphBlockEntry[]=a?.order ?? [{blockId:'A',repeats:1}];
 const current=blocks.find(b=>b.id===selected) ?? blocks[0];
 const selectedIndex=blocks.indexOf(current);
 const update=(nextBlocks=blocks,nextOrder=order,enabled=a?.enabled ?? false)=>onChange({...study,morph:{...m,auto:{min:0,max:2,loops:1,...a,blocks:nextBlocks,order:nextOrder,enabled}}});
 const editGroup=(index:number,value:number)=>{
  if(!Number.isInteger(value)||value<1)return;
  const groups=current.groups.map((n,i)=>i===index?value:n);
  const total=groups.reduce((x,y)=>x+y,0);if(total<3||total>96)return;
  update(blocks.map(b=>b.id===current.id?{...b,groups}:b),order,false);
 };
 return <details className="morph-block-sequence">
  <summary><Layers size={13}/><span>Cell sequencer</span><small>{a?.enabled?'On':`${blocks.length} cell${blocks.length===1?'':'s'}`}</small></summary>
  <div className="morph-block-content">
   <div className="morph-block-heading"><span>Cells</span><button type="button" disabled={blocks.length>=6} onClick={()=>{const id='ABCDEF'.split('').find(id=>!blocks.some(b=>b.id===id))!;update([...blocks,{id,groups:[...current.groups]}],order,false);setSelected(id);}}><Plus size={11}/>New cell</button></div>
   <div className="morph-block-library">{blocks.map((block,index)=><button type="button" key={block.id} aria-pressed={block.id===current.id} aria-label={`Edit cell ${block.id}, grouping ${block.groups.join('-')}`} style={{'--block-color':colors[index]} as CSSProperties} onClick={()=>setSelected(block.id)}><b>{block.id}</b><span>{block.groups.join(' – ')}</span><small>{block.groups.reduce((x,y)=>x+y,0)} notes</small></button>)}</div>
   <div className="morph-block-edit" style={{'--block-color':colors[selectedIndex]} as CSSProperties}>
    <div className="morph-block-heading"><span>Cell {current.id}</span><button type="button" onClick={()=>{const next=applyMorphBlock(study,current.groups);onChange({...next,morph:{...next.morph!,auto:{min:0,max:2,loops:1,...a,blocks,order,enabled:false}}});}}>Audition</button>{blocks.length>1?<button type="button" aria-label={`Delete cell ${current.id}`} onClick={()=>{const next=blocks.filter(b=>b.id!==current.id);const entries=order.filter(e=>e.blockId!==current.id);update(next,entries.length?entries:[{blockId:next[0].id,repeats:1}],false);setSelected(next[0].id);}}><Trash2 size={11}/></button>:null}</div>
    <button type="button" className="morph-block-append" onClick={()=>update(blocks.map(b=>b.id===current.id?{...b,groups:morphGroupCounts(study)}:b),order,false)}>Save current grouping to {current.id}</button>
    <div className="morph-block-groups">{current.groups.map((n,index)=><label key={index}>Group {index+1}<input type="number" min="1" max="94" value={n} aria-label={`Block ${current.id} group ${index+1}`} onChange={e=>editGroup(index,Number(e.target.value))}/></label>)}</div>
   </div>
   <div className="morph-block-heading"><span>Arrange cells</span><button type="button" aria-pressed={Boolean(a?.enabled)} onClick={()=>update(blocks,order,!a?.enabled)}>{a?.enabled?<Square size={11}/>:<Play size={11}/>} {a?.enabled?'Stop sequence':'Enable sequence'}</button></div>
   <div className="morph-block-order">{order.map((entry,index)=>{const color=colors[Math.max(0,blocks.findIndex(b=>b.id===entry.blockId))];return <div key={index} className="morph-block-slot" data-active={a?.enabled && a.activeEntry===index} style={{'--block-color':color} as CSSProperties}><button type="button" aria-label={`Move position ${index+1} earlier`} disabled={index===0} onClick={()=>{const next=[...order];[next[index-1],next[index]]=[next[index],next[index-1]];update(blocks,next,false);}}><ArrowLeft size={12}/></button><select aria-label={`Sequence position ${index+1} block`} value={entry.blockId} onChange={e=>update(blocks,order.map((x,i)=>i===index?{...x,blockId:e.target.value}:x),false)}>{blocks.map(b=><option key={b.id} value={b.id}>{b.id}</option>)}</select><label>×<input type="number" min="1" max="16" aria-label={`Sequence position ${index+1} repeats`} value={entry.repeats} onChange={e=>{const repeats=Number(e.target.value);if(Number.isInteger(repeats)&&repeats>=1&&repeats<=16)update(blocks,order.map((x,i)=>i===index?{...x,repeats}:x),false);}}/></label><button type="button" aria-label={`Move position ${index+1} later`} disabled={index===order.length-1} onClick={()=>{const next=[...order];[next[index+1],next[index]]=[next[index],next[index+1]];update(blocks,next,false);}}><ArrowRight size={12}/></button><button type="button" disabled={order.length<=1} aria-label={`Remove sequence position ${index+1}`} onClick={()=>update(blocks,order.filter((_,i)=>i!==index),false)}>×</button></div>})}</div>
   <button type="button" className="morph-block-append" disabled={order.length>=16} onClick={()=>update(blocks,[...order,{blockId:current.id,repeats:1}],false)}><Plus size={11}/> Add {current.id} to sequence</button>
   <p>{a?.enabled ? `Full sequence export · ${Number(morphSequenceDuration(study).toFixed(2))} seconds. ` : null}Build cells, then arrange them above. Each repeat is one riff loop. Cells change on loop boundaries; accent timing stays fixed. Press Play to hear it. Export records the full arrangement when enabled.</p>
  </div>
 </details>;
}
