import { useRef } from 'react';
import { chooseModulationSpan } from '../lib/riffModulation';
import { enterRiffMorph } from '../lib/riffMorph';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import {
  ChevronLeft,
  ChevronRight,
  Contrast,
  FlipHorizontal2,
  Wrench,
  SlidersVertical,
  Trash2,
  Orbit,
  MoveHorizontal,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from './ui/dropdown-menu';

type RiffPatternToolbarProps = {
  morphStudy?: RiffCycleStudy;
  onMorphChange?: (study: RiffCycleStudy) => void;
  guideTarget?: string;
  explore?: boolean;
  patternToolsLocked: boolean;
  patternActionsDisabled?: boolean;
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
  explore = false,
  morphStudy, onMorphChange,
  patternToolsLocked,
  patternActionsDisabled = false,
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
  const label = explore ? 'Explore' : 'Pattern tools';
  const openingVoices = useRef(false);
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
    openingVoices.current = !voicesOpen;
    onToggleVoices?.();
  };

  return (
    <div
      data-guide={guideTarget}
      data-pattern-tools
      role="toolbar"
      aria-label={label}
      className="ml-auto flex w-fit items-center gap-1 rounded-xl border border-white/8 bg-black/15 p-1"
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex h-8 shrink-0 items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-2.5 text-[11px] text-white/58 transition hover:border-white/16 hover:bg-white/[0.06] hover:text-white/78 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
            aria-label={label}
            title={label}
            data-riff-explore={explore || undefined}
          >
            <span>{label}</span>
            <Wrench size={15} aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={6}
          onCloseAutoFocus={event => {
            if (openingVoices.current) { event.preventDefault(); openingVoices.current = false; }
          }}
          className="z-[180] w-48 max-h-[min(85dvh,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto rounded-xl border-white/15 bg-[#181b24]/95 p-1 text-white shadow-xl backdrop-blur-xl"
        >
          <DropdownMenuGroup aria-label="Pattern actions">
            <DropdownMenuLabel className="px-2 pb-1 pt-1.5 text-[8px] font-medium uppercase tracking-[.14em] text-white/35">Pattern actions</DropdownMenuLabel>
            {[
              { label: 'Move back one step', icon: ChevronLeft, action: () => runPatternTool(() => onOffset(-1)), locked: patternToolsLocked },
              { label: 'Move forward one step', icon: ChevronRight, action: () => runPatternTool(() => onOffset(1)), locked: patternToolsLocked },
              { label: 'Invert', icon: Contrast, action: () => runPatternTool(onInvert), locked: patternToolsLocked },
              { label: 'Mirror', icon: FlipHorizontal2, action: () => runPatternTool(onMirror), locked: patternToolsLocked },
            ].map(({ label, icon: Icon, action, locked }) => (
              <DropdownMenuItem key={label} disabled={patternActionsDisabled || Boolean(morphStudy?.morph)} onSelect={action}
                className="min-h-9 cursor-pointer gap-2 rounded-lg px-2 text-[11px] text-white/75 focus:bg-white/10 focus:text-white">
                <Icon size={13} aria-hidden="true" />{label}
                {locked ? <span className="ml-auto text-[9px] text-white/40">Pro</span> : null}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          {(showVoices || (morphStudy && onMorphChange)) ? <>
            <DropdownMenuSeparator className="my-1.5 bg-white/10" />
            <DropdownMenuGroup aria-label="Modes" className="rounded-lg bg-sky-200/[0.025] p-0.5">
              <DropdownMenuLabel className="px-2 pb-1 pt-1.5 text-[8px] font-medium uppercase tracking-[.14em] text-sky-200/45">Modes</DropdownMenuLabel>
              {showVoices ? <DropdownMenuItem disabled={Boolean(morphStudy?.morph)} onSelect={toggleVoices}
                aria-label={voicesOpen ? 'Hide voices' : 'Voices'}
                className="min-h-9 cursor-pointer gap-2 rounded-lg px-2 text-[11px] text-white/80 focus:bg-white/10 focus:text-white">
                <SlidersVertical size={13} aria-hidden="true" />Voices
                {voicesLocked ? <span className="ml-auto text-[9px] text-white/40">Pro</span> : voicesOpen ? <span className="ml-auto text-[8px] text-sky-200/70">On</span> : null}
              </DropdownMenuItem> : null}
              {morphStudy && onMorphChange ? <>
                <DropdownMenuItem disabled={morphStudy.riffSequenceEnabled || morphStudy.landingEditEnabled || morphStudy.overlay.enabled}
                  onSelect={() => onMorphChange(chooseModulationSpan(morphStudy,0,Math.min(3,morphStudy.riff.stepCount-1)))}
                  className="min-h-9 cursor-pointer gap-2 rounded-lg px-2 text-[11px] text-white/80 focus:bg-white/10 focus:text-white">
                  <Orbit size={13} aria-hidden="true" />Modulate
                  {morphStudy.modulation ? <span className="ml-auto text-[8px] text-sky-200/70">On</span> : null}
                </DropdownMenuItem>
                <DropdownMenuItem disabled={morphStudy.riffSequenceEnabled || morphStudy.landingEditEnabled || morphStudy.overlay.enabled}
                  onSelect={() => onMorphChange(enterRiffMorph(morphStudy))}
                  className="min-h-9 cursor-pointer gap-2 rounded-lg px-2 text-[11px] text-white/80 focus:bg-white/10 focus:text-white">
                  <MoveHorizontal size={13} aria-hidden="true" />Morph
                  {morphStudy.morph ? <span className="ml-auto text-[8px] text-sky-200/70">On</span> : null}
                </DropdownMenuItem>

              </> : null}
            </DropdownMenuGroup>
          </> : null}
          <DropdownMenuSeparator className="my-1.5 bg-white/10" />
          <DropdownMenuItem
            disabled={clearDisabled || Boolean(morphStudy?.morph)}
            onSelect={onClear}
            className="min-h-9 cursor-pointer gap-2 rounded-lg px-2 text-[11px] text-red-300 focus:bg-red-400/10 focus:text-red-200"
          >
            <Trash2 size={13} aria-hidden="true" />
            {clearLabel}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
