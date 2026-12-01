import { chooseModulationSpan } from '../lib/riffModulation';
import type { ReactNode } from 'react';
import { ChevronDown, RotateCcw, SlidersHorizontal, Power } from 'lucide-react';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import { startRiffMorph, stopRiffMorph, setRiffMorphLevel, RIFF_MORPH_GROUPINGS, selectRiffMorphGrouping, setRiffMorphSubdivisions } from '../lib/riffMorph';
import { StudyShellButton } from './StudyInstrumentShell';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuCheckboxItem, DropdownMenuSeparator } from './ui/dropdown-menu';

export default function RiffMorphControls({ study, onChange, children, timingControls }: {
  study: RiffCycleStudy; onChange: (study: RiffCycleStudy) => void; children?: ReactNode; timingControls?: ReactNode;
}) {
  const morph = study.morph;
  const color = study.riff.color;
  const locked = study.riffSequenceEnabled || study.landingEditEnabled || study.overlay.enabled;
  const subdivisionsOn = study.riff.activeSteps.some((on, i) => on && !study.riff.accents[i]);
  const baseGrouping = morph?.groups.join('–');
  const grouping = morph?.groups.map(n => n + morph.level).join(' – ');
  const summaryClass = 'flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 px-3 text-[10px] text-white/65 [&::-webkit-details-marker]:hidden';
  const foldClass = 'group overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.02]';
  const menuClass = 'min-h-9 cursor-pointer gap-2 rounded-lg text-[11px] focus:bg-white/10';

  return <section aria-label="Morph editor" data-morph-controls className="space-y-2">
    {morph ? <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: `${color}26`, background: `linear-gradient(145deg, ${color}0d, rgba(17,17,22,.65))` }}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-white">Accent rhythm</span>
        <span className="text-[9px] font-mono text-white/40" aria-live="polite">{study.riff.stepCount} notes · {morph.level === 0 ? 'original' : `${morph.level > 0 ? '+' : ''}${morph.level}`}</span>
      </div>
      <div className="flex items-center gap-2">
        <StudyShellButton size="square" className="!h-8 !w-9 !rounded-lg !tracking-normal" aria-label="Contract morph"
          disabled={Math.min(...morph.groups) + morph.level <= 1 || study.riff.stepCount - morph.groups.length < 3}
          onClick={() => onChange(setRiffMorphLevel(study, morph.level - 1))}>−1</StudyShellButton>
        <output aria-label="Current morph grouping" aria-live="polite" title={grouping} className="min-w-0 flex-1 truncate rounded-lg border px-1 py-1.5 text-center text-[13px] font-mono font-semibold" style={{ color, background: `${color}12`, borderColor: `${color}30` }}>{grouping}</output>
        <StudyShellButton size="square" className="!h-8 !w-9 !rounded-lg !tracking-normal" aria-label="Expand morph"
          disabled={study.riff.stepCount + morph.groups.length > 96}
          onClick={() => onChange(setRiffMorphLevel(study, morph.level + 1))}>+1</StudyShellButton>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="inline-flex min-h-7 items-center gap-1.5 rounded-lg px-1 text-[10px] text-white/45 transition hover:bg-white/5 hover:text-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25" onClick={() => onChange(setRiffMorphLevel(study, 0))}>
          <RotateCcw size={11} aria-hidden="true" />Original
        </button>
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
            <DropdownMenuSeparator className="bg-white/10" />
            <DropdownMenuItem className={`${menuClass} text-white/60`} onSelect={() => onChange(stopRiffMorph(study))}><Power size={12} aria-hidden="true" />Turn Morph off</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div> : <div className="space-y-2">
      <p className="text-[11px] leading-relaxed text-white/50">Use your accents, or choose a starting grouping.</p>
      <StudyShellButton size="compact" tone="amber" className="w-full" disabled={locked || study.riff.accents.filter((a,i) => a && study.riff.activeSteps[i]).length < 2} onClick={() => onChange(startRiffMorph(study))}>Turn Morph on</StudyShellButton>
      {locked ? <p className="text-[10px] text-white/40">Use a single riff with Ending and Overlay off.</p> : null}
    </div>}

    <details className={foldClass} open={!morph}>
      <summary className={summaryClass}>
        <span>Starting grouping</span>
        <span className="ml-auto font-mono text-[10px]" style={{ color: morph ? color : undefined }}>{baseGrouping ?? 'Presets'}</span>
        <ChevronDown size={12} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div role="group" aria-label="Morph starting groupings" className="grid grid-cols-3 gap-1.5 border-t border-white/[0.06] p-2">
        {RIFF_MORPH_GROUPINGS.map(groups => {
          const label = groups.join('–');
          const selected = baseGrouping === label;
          return <StudyShellButton key={label} size="compact" tone="amber" highlighted={selected} disabled={locked}
            className="min-w-0 !rounded-lg !px-1 !tracking-normal" aria-pressed={selected} aria-label={`Morph grouping ${groups.join('-')}`}
            style={selected ? { color, background: `${color}12`, borderColor: `${color}30` } : undefined}
            onClick={() => onChange(selectRiffMorphGrouping(study, groups))}>{label}</StudyShellButton>;
        })}
      </div>
    </details>

    {timingControls ? <details className={foldClass}>
      <summary className="cursor-pointer px-3 py-2.5 text-[10px] text-white/65">Bar & restart</summary>
      <div className="space-y-2 border-t border-white/5 p-2">{timingControls}<p className="text-[9px] text-white/35">Bar restarts reset the riff and pulse clocks together. Free lets them continue.</p></div>
    </details> : null}
    {morph && children ? <details className={foldClass}>
      <summary className={summaryClass}>
        <span>Subdivisions</span>
        <span className="ml-auto text-[9px] text-white/35">Tap to edit</span>
        <ChevronDown size={12} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-white/[0.06] px-2 pb-2">{children}</div>
    </details> : null}
  </section>;
}
