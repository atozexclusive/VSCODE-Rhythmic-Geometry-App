/** Vector notation avoids missing musical Unicode glyphs on mobile. */
export default function NoteValueGlyph({subdivision}:{subdivision:number}){
 const flags=subdivision===4?0:subdivision===16||subdivision===20?2:subdivision===32?3:1;
 const tuplet=subdivision===12?'3':subdivision===20?'5':null;
 return <svg width="19" height="22" viewBox="0 0 22 26" fill="none" aria-hidden="true" className="shrink-0">
  <ellipse cx="6" cy="20" rx="3.5" ry="2.5" transform="rotate(-20 6 20)" fill="currentColor"/>
  <path d="M9 20V3" stroke="currentColor" strokeWidth="1.5"/>
  {Array.from({length:flags},(_,i)=><path key={i} d={`M9 ${3+i*4} Q19 ${7+i*4} 14 ${13+i*4}`} stroke="currentColor" strokeWidth="1.5"/>)}
  {tuplet?<text x="18" y="24" fill="currentColor" fontSize="8" textAnchor="middle">{tuplet}</text>:null}
 </svg>;
}
