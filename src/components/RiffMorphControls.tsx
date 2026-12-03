import MorphBlockSequencer from './MorphBlockSequencer';
import { chooseModulationSpan } from '../lib/riffModulation';
import StepCountControl from './StepCountControl';
import { ChevronDown, RotateCcw, SlidersHorizontal, Power, LogOut, CircleHelp } from 'lucide-react';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import { startRiffMorph, stopRiffMorph, setRiffMorphLevel, RIFF_MORPH_GROUPINGS, selectRiffMorphGrouping, setRiffMorphSubdivisions, morphGroupCounts, setMorphGroupCount } from '../lib/riffMorph';
import InstrumentActionButton from './InstrumentActionButton';
import './RiffMorphControls.css';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuCheckboxItem } from './ui/dropdown-menu';

export default function RiffMorphControls({ study, onChange, onOpenGuide }: {
  study: RiffCycleStudy; onChange: (study: RiffCycleStudy) => void;
  onOpenGuide?: () => void;
}) {
  const morph = study.morph;
  const color = study.riff.color;
  const locked = study.riffSequenceEnabled || study.landingEditEnabled || study.overlay.enabled;
  const subdivisionsOn = study.riff.activeSteps.some((on, i) => on && !study.riff.accents[i]);
  const baseGrouping = morph?.groups.join('–');
  const grouping = morphGroupCounts(study).join(' – ');
  const foldClass = 'group overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.02]';
  const menuClass = 'min-h-9 cursor-pointer gap-2 rounded-lg text-[11px] focus:bg-white/10';
  const accentRhythmMenu = <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <button type="button" data-guide="morph-presets" aria-label="Choose accent rhythm" className="inline-flex min-h-7 items-center gap-1.5 rounded-md px-1 text-[10px] text-white/85 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-sky-300">Accent rhythm<ChevronDown size={12} aria-hidden="true" /></button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" sideOffset={6} className="z-[190] grid w-72 max-w-[calc(100vw-32px)] grid-cols-3 gap-1.5 rounded-xl border-white/15 bg-[#181b24]/95 p-2 text-white shadow-xl backdrop-blur-xl">
      {RIFF_MORPH_GROUPINGS.map(groups => {
        const label = groups.join('–');
        const selected = baseGrouping === label;
        return <DropdownMenuItem key={label} disabled={locked} aria-label={`Morph grouping ${groups.join('-')}`}
          className="morph-grouping-preset cursor-pointer focus:bg-white/10" style={{color:selected ? color : undefined,borderColor:selected ? `${color}50` : undefined,background:selected ? `${color}12` : undefined}}
          onSelect={() => onChange(selectRiffMorphGrouping(study,groups))}><MorphGroupingGlyph groups={groups} /><span>{label}</span></DropdownMenuItem>;
      })}
    </DropdownMenuContent>
  </DropdownMenu>;

  return <section aria-label="Morph editor" data-guide="morph-overview" data-morph-controls className="space-y-2">
    {morph ? <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: `${color}26`, background: `linear-gradient(145deg, ${color}0d, rgba(17,17,22,.65))` }}>
      <div className="flex items-center justify-between gap-2">
        {accentRhythmMenu}
        <div className="flex items-center gap-2">
          {onOpenGuide ? <button type="button" onClick={onOpenGuide} aria-label="Open Morph guide" title="Morph guide" className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-white/60 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-300"><CircleHelp size={15} /></button> : null}
          <span className="sr-only" aria-live="polite">{study.riff.stepCount} notes · {morph.level === 0 ? 'original' : `${morph.level > 0 ? '+' : ''}${morph.level}`}</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label="Morph tools" className="inline-flex min-h-7 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.035] px-2 text-[10px] text-white/60 transition hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25">
              <span>Tools</span><SlidersHorizontal size={12} aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="z-[190] w-48 rounded-xl border-white/15 bg-[#181b24]/95 p-1 text-white shadow-xl backdrop-blur-xl">
            <DropdownMenuCheckboxItem className={menuClass} checked={Boolean(study.showPhraseGroupings)} onCheckedChange={checked => onChange({ ...study, showPhraseGroupings: checked })}>Grouping</DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem className={menuClass} checked={subdivisionsOn} onCheckedChange={checked => onChange(setRiffMorphSubdivisions(study, checked))}>Subdivision sound</DropdownMenuCheckboxItem>
            <DropdownMenuItem className={menuClass} onSelect={() => onChange(chooseModulationSpan(study,0,Math.min(3,study.riff.stepCount-1)))}>Modulate this riff</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        </div>
      </div>
      <DropdownMenu><DropdownMenuTrigger asChild><button type="button" data-guide="morph-grouping" aria-label="Edit morph grouping" className="block w-full rounded-lg border px-2 py-2 text-center text-[14px] font-mono font-semibold" style={{color,background:`${color}12`,borderColor:`${color}30`}}>{grouping}<ChevronDown size={12} className="ml-2 inline opacity-50" /></button></DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="z-[190] flex gap-2 rounded-xl border-white/15 bg-[#181b24] p-3 text-white">{morphGroupCounts(study).map((count,index)=><label key={index} className="text-center text-[9px] text-white/50">Group {index+1}<input type="number" min="1" max="94" aria-label={`Morph group ${index+1} subdivisions`} value={count} onChange={event=>onChange(setMorphGroupCount(study,index,Number(event.target.value)))} className="mt-1 block w-14 rounded-lg border border-white/15 bg-white/5 p-2 text-center text-sm text-white" /></label>)}</DropdownMenuContent>
      </DropdownMenu>
      <div data-guide="morph-density" className="instrument-actions">
        <InstrumentActionButton label="Contract" detail="−1 in each group" accent={color} icon={<MorphDensityGlyph expanded={false} />}
          aria-label="Contract morph" disabled={Math.min(...morphGroupCounts(study)) <= 1 || study.riff.stepCount - morph.groups.length < 3}
          onClick={() => onChange(setRiffMorphLevel(study, morph.level - 1))} />
        <InstrumentActionButton label="Expand" detail="+1 in each group" accent={color} emphasis icon={<MorphDensityGlyph expanded />}
          aria-label="Expand morph" disabled={study.riff.stepCount + morph.groups.length > 96}
          onClick={() => onChange(setRiffMorphLevel(study, morph.level + 1))} />
      </div>
      <div data-guide="morph-return" className="instrument-actions">
        <InstrumentActionButton density="compact" label="Original" detail="Reset grouping" accent={color}
          aria-label="Reset Morph to original" icon={<RotateCcw size={16} />} onClick={() => onChange(setRiffMorphLevel({...study,morph:{...morph,groupOffsets:undefined,auto:morph.auto?{...morph.auto,enabled:false}:undefined}}, 0))} />
        <InstrumentActionButton density="compact" label="Exit Morph" detail="Restore base riff" accent={color}
          aria-label="Exit Morph" title="Turn Morph off and restore the original riff" icon={<LogOut size={16} />}
          onClick={() => onChange(stopRiffMorph(study))} />
      </div>
    </div> : <div className="space-y-2">
      {accentRhythmMenu}
      <p className="text-[11px] leading-relaxed text-white/50">Use your accents, or choose a starting grouping.</p>
      <div className="instrument-actions !grid-cols-1"><InstrumentActionButton label="Turn Morph on" detail="Lock the accents · reshape subdivisions" accent={color} emphasis icon={<Power size={19} />} disabled={locked || study.riff.accents.filter((a,i) => a && study.riff.activeSteps[i]).length < 2} onClick={() => onChange(startRiffMorph(study))} /></div>
      {locked ? <p className="text-[10px] text-white/40">Use a single riff with Ending and Overlay off.</p> : null}
    </div>}

    {morph ? <MorphBlockSequencer study={study} onChange={onChange} /> : null}

    {morph ? <details className={foldClass}>
      <summary className="cursor-pointer px-3 py-2.5 text-[10px] text-white/65">Step editor <span className="float-right text-white/35">{study.riff.stepCount} steps</span></summary>
      <div className="space-y-3 border-t border-white/5 p-2">
        <StepCountControl value={study.riff.stepCount} color={color} label="Morph steps" min={Math.max(3, study.riff.stepCount - morphGroupCounts(study)[morph.groups.length - 1] + 1)} max={96}
          onChange={count => {
            const groups = morphGroupCounts(study);
            onChange(setMorphGroupCount(study, groups.length - 1, groups[groups.length - 1] + count - study.riff.stepCount));
          }} />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(36px,1fr))] gap-1">
          {study.riff.activeSteps.map((active, index) => <button key={index} type="button" aria-label={`Morph step ${index+1}, ${study.riff.accents[index] ? 'accent' : active ? 'hit' : 'rest'}`} aria-pressed={active}
            className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border text-[9px] focus-visible:outline-2 focus-visible:outline-sky-300"
            style={{ color: active ? color : '#ffffff55', borderColor: active ? `${color}55` : '#ffffff15', background: active ? `${color}12` : 'transparent' }}
            onClick={() => onChange({...study, riff:{...study.riff, activeSteps:study.riff.activeSteps.map((value,i)=>i===index?!value:value)}, morph:{...morph,auto:morph.auto?{...morph.auto,enabled:false}:undefined}})}>
            <span>{index+1}</span><span>{active ? study.riff.accents[index] ? '◆' : '●' : '○'}</span>
          </button>)}
        </div>
        <p className="text-[9px] text-white/40">Tap for hit or rest. Adding or removing steps changes the last group; accent positions stay fixed.</p>
      </div>
    </details> : null}
  </section>;
}


function MorphDensityGlyph({ expanded }: { expanded: boolean }) {
  const anchors = [[16,4],[28,25],[4,25]];
  const divisions = expanded ? 4 : 2;
  return <svg viewBox="0 0 32 32" width="30" height="30" fill="none">
    <path d="M16 4L28 25H4Z" stroke="currentColor" strokeWidth="1" opacity=".45" />
    {anchors.map(([x,y],i)=><circle key={`anchor-${i}`} cx={x} cy={y} r="2.1" fill="currentColor" />)}
    {anchors.flatMap(([x,y],i)=>Array.from({length:divisions-1},(_,j)=>{
      const t=(j+1)/divisions, next=anchors[(i+1)%anchors.length];
      return <circle key={`${i}-${j}`} cx={x+(next[0]-x)*t} cy={y+(next[1]-y)*t} r="1.1" fill="currentColor" opacity=".7" />;
    }))}
  </svg>;
}

function MorphGroupingGlyph({ groups }: { groups: readonly number[] }) {
  const total=groups.reduce((sum,n)=>sum+n,0);
  let cursor=0;
  const points=groups.map(n=>{
    const angle=cursor/total*Math.PI*2-Math.PI/2;
    cursor+=n;
    return [16+Math.cos(angle)*11,16+Math.sin(angle)*11];
  });
  return <svg viewBox="0 0 32 32" width="22" height="22" fill="none" aria-hidden="true">
    <circle cx="16" cy="16" r="11" stroke="currentColor" opacity=".17" />
    <polygon points={points.map(p=>p.join(',')).join(' ')} stroke="currentColor" strokeWidth="1.2" fill="currentColor" fillOpacity=".06" />
    {points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="1.7" fill="currentColor" />)}
  </svg>;
}
