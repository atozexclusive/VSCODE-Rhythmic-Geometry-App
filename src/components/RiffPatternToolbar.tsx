import { useState } from 'react';
import { chooseModulationSpan } from '../lib/riffModulation';
import RiffMorphControls from './RiffMorphControls';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import {
  ChevronLeft,
  ChevronRight,
  Contrast,
  FlipHorizontal2,
  Wrench,
  SlidersVertical,
  Trash2,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,

} from './ui/dropdown-menu';

type RiffPatternToolbarProps = {
  morphStudy?: RiffCycleStudy;
  onMorphChange?: (study: RiffCycleStudy) => void;
  guideTarget?: string;
  patternToolsLocked: boolean;
  voicesLocked?: boolean;
  showVoices?: boolean;
  clearLabel?: string;
  voicesOpen?: boolean;
  clearDisabled?: boolean;
  onOffset: (steps: number) => void;
  onInvert: () => void;
  onMirror: () => void;
  onToggleVoices?: () => void;
  onClear: () => void;
  onLockedPatternTools: () => void;
  onLockedVoices?: () => void;
};

export default function RiffPatternToolbar({
  guideTarget,
  morphStudy, onMorphChange,
  patternToolsLocked,
  voicesLocked = false,
  voicesOpen = false,
  showVoices = true,
  clearLabel = 'Clear riff',
  clearDisabled = false,
  onOffset,
  onInvert,
  onMirror,
  onToggleVoices,
  onClear,
  onLockedPatternTools,
  onLockedVoices,
}: RiffPatternToolbarProps) {
  const [morphOpen, setMorphOpen] = useState(false);
  const runPatternTool = (action: () => void) => {
    if (patternToolsLocked) {
      onLockedPatternTools();
      return;
    }
    action();
  };

  const toggleVoices = () => {
    if (voicesLocked) {
      onLockedVoices?.();
      return;
    }
    onToggleVoices?.();
  };

  return (
    <div
      data-guide={guideTarget}
      data-pattern-tools
      role="toolbar"
      aria-label="Pattern tools"
      className="ml-auto flex w-fit items-center gap-1 rounded-xl border border-white/8 bg-black/15 p-1"
    >
      <DropdownMenu onOpenChange={open => { if (!open) { setMorphOpen(false); } }}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex h-8 shrink-0 items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-2.5 text-[11px] text-white/58 transition hover:border-white/16 hover:bg-white/[0.06] hover:text-white/78 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
            aria-label="Pattern tools"
            title="Pattern tools"
          >
            <span>Pattern tools</span>
            <Wrench size={15} aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={6}
          className={`z-[180] ${morphOpen ? 'w-64' : 'w-48'} max-h-[min(85dvh,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto rounded-xl border-white/15 bg-[#181b24]/95 p-1 text-white shadow-xl backdrop-blur-xl`}
        >
          {!morphOpen ? [
            { label: 'Move back one step', icon: ChevronLeft, action: () => runPatternTool(() => onOffset(-1)), locked: patternToolsLocked },
            { label: 'Move forward one step', icon: ChevronRight, action: () => runPatternTool(() => onOffset(1)), locked: patternToolsLocked },
            { label: 'Invert', icon: Contrast, action: () => runPatternTool(onInvert), locked: patternToolsLocked },
            { label: 'Mirror', icon: FlipHorizontal2, action: () => runPatternTool(onMirror), locked: patternToolsLocked },
            ...(showVoices ? [{ label: voicesOpen ? 'Hide voices' : 'Voices', icon: SlidersVertical, action: toggleVoices, locked: voicesLocked }] : []),
          ].map(({ label, icon: Icon, action, locked }) => (
            <DropdownMenuItem
              key={label}
              disabled={Boolean(morphStudy?.morph)}
              onSelect={action}
              className="min-h-9 cursor-pointer gap-2 rounded-lg px-2 text-[11px] text-white/75 focus:bg-white/10 focus:text-white"
            >
              <Icon size={13} aria-hidden="true" />
              {label}
              {locked ? <span className="ml-auto text-[9px] text-white/40">Pro</span> : null}
            </DropdownMenuItem>
          )) : null}
          {morphStudy && onMorphChange ? <>
            <DropdownMenuItem disabled={morphStudy.riffSequenceEnabled || morphStudy.landingEditEnabled || morphStudy.overlay.enabled} onSelect={() => onMorphChange(chooseModulationSpan(morphStudy,0,Math.min(3,morphStudy.riff.stepCount-1)))} className="min-h-9 gap-2 rounded-lg text-[11px]">◷ Modulate</DropdownMenuItem>
            <DropdownMenuItem onSelect={event => { event.preventDefault(); setMorphOpen(!morphOpen); }} className="min-h-9 gap-2 rounded-lg text-[11px]">↔ Morph{morphStudy.morph ? ' · On' : ''}</DropdownMenuItem>
            {morphOpen ? <div className="space-y-3 rounded-xl border border-white/15 bg-[#181b24] p-3 text-white" onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
              <RiffMorphControls study={morphStudy} onChange={onMorphChange} />
            </div> : null}
          </> : null}
          {!morphOpen ? <DropdownMenuItem
            disabled={clearDisabled || Boolean(morphStudy?.morph)}
            onSelect={onClear}
            className="min-h-9 cursor-pointer gap-2 rounded-lg px-2 text-[11px] text-red-300 focus:bg-red-400/10 focus:text-red-200"
          >
            <Trash2 size={13} aria-hidden="true" />
            {clearLabel}
          </DropdownMenuItem> : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
