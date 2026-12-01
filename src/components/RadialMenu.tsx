import CanvasEditorDialog from './CanvasEditorDialog';
// ============================================================
// Orbital Polymeter — Radial Context Menu
// Appears on long-press of an orbit for quick actions
// ============================================================

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X, Lock, Minus, Plus, Trash2 } from 'lucide-react';
import { type HarmonySettings } from '../lib/audioEngine';
import { useIsMobile } from '../hooks/use-mobile';

function OrbitCountInput({ value, max, label, color, onChange }: {
  value: number; max: number; label: string; color: string; onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = Number(draft);
    const next = draft.trim() && Number.isFinite(parsed) ? Math.max(1, Math.min(max, Math.round(parsed))) : value;
    setDraft(String(next));
    if (next !== value) onChange(next);
  };
  return <input type="number" inputMode="numeric" min={1} max={max} value={draft}
    aria-label={`Type ${label} orbits`} className="orbit-count-input rounded-lg border px-2 py-0.5 text-center font-mono text-[10px]"
    style={{ color, background: `${color}12`, borderColor: `${color}36`, width: `${Math.max(7, draft.length + 4)}ch` }}
    onFocus={event => event.currentTarget.select()} onChange={event => setDraft(event.currentTarget.value)} onBlur={commit}
    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') setDraft(String(value)); }} />;
}

interface RadialMenuProps {
  embedded?: boolean;
  defaultAllOrbits?: boolean;
  selectionRequestVersion?: number;
  x: number;
  y: number;
  orbitId: string;
  orbitColor: string;
  orbitPulseCount?: number;
  orbitPulseMax?: number;
  orbitDegree?: number;
  orbitRegister?: -1 | 0 | 1;
  orbitOptions?: Array<{ id: string; label: string; color: string; pulseCount?: number }>;
  harmonySettings?: HarmonySettings;
  guideMode?: boolean;
  entityLabel?: 'Orbit' | 'Layer';
  layerStepEditor?: ReactNode;
  layerSequencer?: ReactNode;
  colorControl?: ReactNode;
  headerActions?: ReactNode;
  radius?: number;
  onChangeRadius?: (id: string, radius: number) => void;
  colorEditingLocked?: boolean;
  onLockedFeature?: (feature: 'color-editing') => void;
  onSelectOrbit?: (orbitId: string) => void;
  onAdd?: () => void;
  addDisabled?: boolean;
  onChangePulseCount?: (orbitId: string, pulseCount: number) => void;
  onChangeColor: (orbitId: string, color: string) => void;
  onChangeHarmony?: (updates: Partial<HarmonySettings>) => void;
  onChangeOrbitRole?: (
    orbitId: string,
    updates: { harmonyDegree?: number; harmonyRegister?: -1 | 0 | 1 },
  ) => void;
  onDelete: (orbitId: string) => void;
  onClose: () => void;
}

const QUICK_COLORS = [
  '#00FFAA', '#32CD32', '#72F1B8', '#44FF88',
  '#3388FF', '#88CCFF', '#00CCFF', '#7D89FF',
  '#FF3366', '#FF4488', '#FF0088', '#FF7799',
  '#FFAA00', '#FFCC00', '#FF6600', '#AA44FF',
];

export default function RadialMenu({
  embedded = false,
  defaultAllOrbits = false,
  selectionRequestVersion,
  x,
  y,
  orbitId,
  orbitColor,
  orbitPulseCount,
  orbitPulseMax = 32,
  orbitOptions = [],
  entityLabel = 'Orbit',
  guideMode = false,
  layerStepEditor,
  layerSequencer,
  colorControl,
  headerActions,
  radius,
  onChangeRadius,
  colorEditingLocked = false,
  onLockedFeature,
  onSelectOrbit,
  onAdd,
  addDisabled = false,
  onChangePulseCount,
  onChangeColor,
  onDelete,
  onClose,
}: RadialMenuProps) {
  const mobileViewport = useIsMobile();
  const docked = entityLabel === 'Layer' || guideMode || mobileViewport;
  // Layer contents stay compact from the first frame; mounting the viewport
  // hook must not resize or reposition the shared dialog after it opens.
  const isMobile = embedded || docked || mobileViewport;
  const menuRef = useRef<HTMLDivElement>(null);
  const [allOrbits, setAllOrbits] = useState(defaultAllOrbits);
  useEffect(() => setAllOrbits(defaultAllOrbits), [defaultAllOrbits]);
  useEffect(() => { if (selectionRequestVersion != null) setAllOrbits(false); }, [selectionRequestVersion]);
  const supportsAll = entityLabel === 'Orbit' && orbitOptions.some(orbit => orbit.pulseCount != null);
  const [hoveredColor, setHoveredColor] = useState<string | null>(null);
  const selectedOrbitLabel =
    orbitOptions.find((orbit) => orbit.id === orbitId)?.label ?? entityLabel;
  const selectedOrbitNumber = Math.max(1, Math.round(orbitPulseCount ?? 1));
  const ratioSliderMax = Math.max(1, entityLabel === 'Orbit' ? Math.min(100, orbitPulseMax) : orbitPulseMax);
  const mobileViewportWidth = typeof window !== 'undefined' ? window.innerWidth : 390;
  const mobileViewportHeight = typeof window !== 'undefined' ? window.innerHeight : 760;
  const mobileMenuWidth = Math.min(350, mobileViewportWidth - 24);
  const mobileMenuLeft = Math.max(8, Math.min(x - mobileMenuWidth / 2, mobileViewportWidth - mobileMenuWidth - 8));
  const mobileMenuTop = Math.max(16, Math.min(y + 12, mobileViewportHeight - 400));
  const mobileSectionStyle = {
    borderColor: 'rgba(255,255,255,0.065)',
    background:
      'linear-gradient(180deg, rgba(255,255,255,0.028), rgba(255,255,255,0.012))',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05)',
  };
  const mobileSectionTitleStyle = {
    color: 'rgba(244,250,255,0.78)',
    textShadow: '0 0 14px rgba(255,255,255,0.14)',
  };

  useEffect(() => {
    if (docked || embedded) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleTouchOutside = (e: TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('mousedown', handleClick);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('touchstart', handleTouchOutside);
    return () => {
      window.removeEventListener('mousedown', handleClick);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('touchstart', handleTouchOutside);
    };
  }, [entityLabel, onClose, docked, embedded]);

  const controls = <>{!docked ? <>      {isMobile && !embedded && (
        <div className="flex justify-center mb-1.5">
          <div
            className="h-1.5 w-8 rounded-full"
            style={{ background: 'rgba(255,255,255,0.14)' }}
          />
        </div>
      )}

      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <div
            className={`${isMobile ? 'w-3 h-3' : 'w-3 h-3'} rounded-full`}
            style={{ backgroundColor: orbitColor, boxShadow: `0 0 10px ${orbitColor}88` }}
          />
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.2em]" style={{ color: 'rgba(255,255,255,0.55)' }}>
              Edit {entityLabel}
            </div>
            {isMobile ? (
              <div className="mt-0.5 text-[9px] font-mono uppercase tracking-[0.16em]" style={{ color: orbitColor }}>
                {allOrbits ? 'All orbits' : selectedOrbitLabel}
              </div>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!allOrbits ? <button
            onClick={() => {
              onDelete(orbitId);
              onClose();
            }}
            onMouseEnter={() => setHoveredColor('DELETE')}
            onMouseLeave={() => setHoveredColor(null)}
            className={`${isMobile ? 'h-7 w-7' : 'w-8 h-8'} rounded-lg text-red-400 flex items-center justify-center transition-all`}
            style={{
              background: hoveredColor === 'DELETE' ? 'rgba(239, 68, 68, 0.22)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${hoveredColor === 'DELETE' ? 'rgba(239, 68, 68, 0.35)' : 'rgba(255,255,255,0.08)'}`,
            }}
            aria-label={`Delete ${entityLabel.toLowerCase()}`}
            title={`Delete ${entityLabel.toLowerCase()}`}
          >
            <Trash2 size={isMobile ? 14 : 15} />
          </button> : null}
          {isMobile && (
            <button
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[10px] font-mono uppercase tracking-[0.18em]"
              style={{
                color: 'rgba(255,255,255,0.65)',
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
              }}
              aria-label={`Close ${entityLabel.toLowerCase()} menu`}
              title={`Close ${entityLabel.toLowerCase()} menu`}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

</> : null}
      {orbitOptions.length > 1 || onAdd ? (
        <div data-guide="canvas-editor-switch" className={`${isMobile ? 'mt-2 px-1' : 'mt-3 rounded-xl border p-2'}`} style={isMobile ? undefined : { borderColor: 'rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.035)' }}>
          <div
            className="mb-1.5 text-[8px] font-mono uppercase tracking-[0.16em]"
            style={isMobile ? mobileSectionTitleStyle : { color: 'rgba(255,255,255,0.58)' }}
          >
            Quick Swap {entityLabel}
          </div>
          <div className={`flex ${isMobile ? 'gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]' : 'grid grid-cols-2 gap-2'}`}>
            {supportsAll ? <button type="button" onClick={() => setAllOrbits(true)} aria-pressed={allOrbits}
              className="flex min-h-6 min-w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.035] px-2 text-[9px] font-mono uppercase tracking-[0.13em] text-white/60 aria-pressed:border-white/40 aria-pressed:bg-white/10 aria-pressed:text-white">All</button> : null}
            {orbitOptions.map((orbit) => {
              const active = !allOrbits && orbit.id === orbitId;
              const orbitIndex = orbitOptions.findIndex((option) => option.id === orbit.id);
              return (
                <button
                  key={orbit.id}
                  type="button"
                  onClick={() => { setAllOrbits(false); onSelectOrbit?.(orbit.id); }}
                  className={`${isMobile ? 'flex h-6 min-w-8 shrink-0 items-center justify-center rounded-lg px-2 text-[9px]' : 'rounded-xl px-3 py-2 text-[10px]'} border font-mono uppercase tracking-[0.13em] transition-all active:scale-[0.98]`}
                  style={{
                    background: active ? `${orbit.color}18` : 'rgba(255,255,255,0.035)',
                    borderColor: active ? `${orbit.color}44` : 'rgba(255,255,255,0.08)',
                    color: active ? orbit.color : 'rgba(255,255,255,0.58)',
                    boxShadow: active ? `0 0 0 1px ${orbit.color}18 inset, 0 0 20px ${orbit.color}10` : 'none',
                  }}
                >
                  {isMobile ? orbitIndex + 1 : orbit.label}
                </button>
              );
            })}
            {onAdd ? (
              <button
                type="button"
                onClick={onAdd}
                disabled={addDisabled}
                aria-label={`Add ${entityLabel.toLowerCase()}`}
                title={addDisabled ? `${entityLabel} limit reached` : `Add ${entityLabel.toLowerCase()}`}
                className={`${isMobile ? 'flex h-6 min-w-8 shrink-0 items-center justify-center rounded-lg px-2' : 'flex items-center justify-center rounded-xl px-3 py-2'} border border-emerald-200/20 bg-emerald-200/[0.06] text-emerald-200/80 transition-all active:scale-[0.98] disabled:opacity-30 disabled:cursor-not-allowed`}
              >
                <Plus size={13} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {docked && layerSequencer ? <div className="mt-3">{layerSequencer}</div> : null}
      {docked && layerStepEditor ? layerStepEditor : onChangePulseCount ? (
        (allOrbits ? orbitOptions : [{ id: orbitId, label: selectedOrbitLabel, color: orbitColor, pulseCount: selectedOrbitNumber }]).map((orbit) => {
          const orbitId = orbit.id;
          const orbitColor = orbit.color;
          const selectedOrbitLabel = orbit.label;
          const selectedOrbitNumber = Math.max(1, Math.round(orbit.pulseCount ?? 1));
          const ratioSliderValue = Math.min(selectedOrbitNumber, ratioSliderMax);
          return (
        <div key={orbitId} data-guide="canvas-editor-count" className={`${isMobile ? 'mt-1.5 rounded-lg border p-1.5' : 'mt-3 rounded-xl border p-2'}`} style={entityLabel === 'Layer' ? { ...mobileSectionStyle, borderColor: `${orbitColor}45`, background: `linear-gradient(145deg, ${orbitColor}14, rgba(255,255,255,0.025))` } : isMobile ? mobileSectionStyle : { borderColor: 'rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.035)' }}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <div
              className={`${entityLabel === 'Layer' ? 'text-[10px] font-semibold' : 'text-[8px]'} font-mono uppercase tracking-[0.16em]`}
              style={isMobile ? mobileSectionTitleStyle : { color: 'rgba(255,255,255,0.58)' }}
            >
              {allOrbits ? selectedOrbitLabel : entityLabel === 'Layer' ? 'Steps' : 'Orbits'}
            </div>
            <OrbitCountInput value={selectedOrbitNumber} max={orbitPulseMax ?? 1000} label={selectedOrbitLabel} color={orbitColor}
              onChange={value => onChangePulseCount(orbitId, value)} />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangePulseCount(orbitId, selectedOrbitNumber - 1)}
              className={`${entityLabel === 'Layer' ? 'h-6 w-6' : isMobile ? 'h-6 w-6' : 'h-7 w-7'} shrink-0 rounded-lg border flex items-center justify-center transition active:scale-[0.96]`}
              style={{
                color: 'rgba(255,255,255,0.74)',
                background: 'rgba(255,255,255,0.05)',
                borderColor: 'rgba(255,255,255,0.08)',
              }}
              aria-label={`Lower ${selectedOrbitLabel} ${entityLabel === 'Layer' ? 'steps' : 'orbits'}`}
              title={`Lower ${selectedOrbitLabel}`}
            >
              <Minus size={isMobile ? 13 : 14} />
            </button>
            <input
              type="range"
              min="1"
              max={String(ratioSliderMax)}
              step="1"
              value={ratioSliderValue}
              onChange={(event) => onChangePulseCount(orbitId, parseInt(event.target.value, 10) || 1)}
              className={`touch-slider rg-compact-slider orbit-count-slider ${entityLabel === 'Layer' ? 'layer-steps-slider' : ''} min-w-0 flex-1`}
              style={{ ['--slider-accent' as string]: orbitColor }}
              aria-label={`Set ${selectedOrbitLabel} ${entityLabel === 'Layer' ? 'steps' : 'orbits'}`}
            />
            <button
              type="button"
              onClick={() => onChangePulseCount(orbitId, selectedOrbitNumber + 1)}
              className={`${entityLabel === 'Layer' ? 'h-6 w-6' : isMobile ? 'h-6 w-6' : 'h-7 w-7'} shrink-0 rounded-lg border flex items-center justify-center transition active:scale-[0.96]`}
              style={{
                color: 'rgba(255,255,255,0.74)',
                background: 'rgba(255,255,255,0.05)',
                borderColor: 'rgba(255,255,255,0.08)',
              }}
              aria-label={`Raise ${selectedOrbitLabel} ${entityLabel === 'Layer' ? 'steps' : 'orbits'}`}
              title={`Raise ${selectedOrbitLabel}`}
            >
              <Plus size={isMobile ? 13 : 14} />
            </button>
          </div>
        </div>
          );
        })
      ) : null}

      {onChangeRadius && radius != null ? (
        <div className="mt-1.5 flex items-center gap-2 rounded-lg px-1 py-1">
          <label htmlFor={`layer-radius-${orbitId}`} className="shrink-0 text-[8px] font-mono uppercase tracking-[0.12em] text-white/45">
            Radius
          </label>
          <input
            id={`layer-radius-${orbitId}`}
            type="range"
            min="70"
            max="320"
            step="2"
            value={radius}
            onChange={(event) => onChangeRadius(orbitId, parseInt(event.target.value, 10) || 70)}
            className="touch-slider rg-compact-slider orbit-count-slider min-w-0 flex-1"
            style={{ ['--slider-accent' as string]: orbitColor }}
            aria-label={`Set ${selectedOrbitLabel} radius`}
          />
          <span className="w-6 text-right text-[8px] font-mono text-white/45">{radius}</span>
        </div>
      ) : null}

{(!docked || entityLabel === 'Orbit') && !allOrbits ? (      <div data-guide="canvas-editor-color" className={isMobile ? 'mt-1.5 rounded-lg border p-1.5' : 'mt-3'} style={isMobile ? mobileSectionStyle : undefined}>
        <div
          className="text-[10px] font-mono uppercase tracking-[0.2em]"
          style={isMobile ? mobileSectionTitleStyle : { color: 'rgba(255,255,255,0.45)' }}
        >
          Color
        </div>
        <div className={`grid ${isMobile ? 'mt-1.5 grid-cols-8 gap-1' : 'mt-3 grid-cols-4 gap-1.5'}`}>
          {QUICK_COLORS.map((color) => {
            const isActive = color === orbitColor;
            const isHovered = color === hoveredColor;

            return (
              <button
                key={color}
                onClick={() => {
                  if (colorEditingLocked) {
                    onLockedFeature?.('color-editing');
                    return;
                  }
                  onChangeColor(orbitId, color);
                  if (!isMobile) onClose();
                }}
                onMouseEnter={() => setHoveredColor(color)}
                onMouseLeave={() => setHoveredColor(null)}
                onTouchStart={() => setHoveredColor(color)}
                onTouchEnd={() => setHoveredColor(null)}
                className={`relative ${isMobile ? 'h-5' : 'h-8'} rounded-md transition-all`}
                style={{
                  background: colorEditingLocked
                    ? 'rgba(255,255,255,0.035)'
                    : `linear-gradient(160deg, rgba(255,255,255,0.32), transparent 48%, rgba(0,0,0,0.12)), ${color}`,
                  boxShadow: colorEditingLocked
                    ? 'none'
                    : isActive
                      ? `inset 0 1px 2px rgba(255,255,255,0.5), 0 0 14px ${color}BB, 0 0 5px ${color}88`
                      : isHovered ? `inset 0 1px 2px rgba(255,255,255,0.4), 0 0 14px ${color}99` : `inset 0 1px 2px rgba(255,255,255,0.35), 0 0 10px ${color}70`,
                  border: colorEditingLocked
                    ? '1px solid rgba(255,255,255,0.1)'
                    : isActive ? '2px solid white' : '1px solid rgba(255,255,255,0.14)',
                  transform: `scale(${isActive || isHovered ? 1.05 : 1})`,
                  filter: colorEditingLocked ? 'grayscale(0.65)' : undefined,
                }}
                aria-label={`Set ${entityLabel.toLowerCase()} color to ${color}`}
                aria-pressed={isActive}
                title={`Set ${entityLabel.toLowerCase()} color to ${color}`}
              >
                {colorEditingLocked ? (
                  <span className="pointer-events-none absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full border border-white/14 bg-black/42 text-white/68">
                    <Lock size={9} strokeWidth={2.4} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>) : null}
</>;
  if (embedded && !docked) return <div className="space-y-2">{controls}</div>;
  if (docked) return <CanvasEditorDialog mobileCompact embedded={embedded} guideMode={guideMode} title={`Edit ${selectedOrbitLabel}`} color={orbitColor} colorControl={colorControl} onClose={onClose}
    headerActions={<>{headerActions}<button type="button" onClick={() => { onDelete(orbitId); onClose(); }} aria-label={`Delete ${entityLabel.toLowerCase()}`} className="rounded-lg p-2 text-red-400 hover:bg-red-400/10"><Trash2 size={16} /></button></>}>
    {controls}
  </CanvasEditorDialog>;
  return <div ref={menuRef} data-orbit-quick-editor
    className={`fixed z-[100] border ${isMobile ? 'overflow-y-auto rounded-2xl p-2 pb-4 [scrollbar-width:none]' : 'w-72 overflow-y-auto rounded-2xl p-3 pb-5'}`}
    style={{
      left: isMobile ? mobileMenuLeft : x, width: isMobile ? mobileMenuWidth : undefined,
      maxHeight: isMobile ? Math.min(430, mobileViewportHeight - mobileMenuTop - 16) : undefined,
      top: isMobile ? mobileMenuTop : y, transform: isMobile ? 'none' : 'translate(-50%, -50%)',
      background: isMobile ? `radial-gradient(circle at 12% 0%, ${orbitColor}14, transparent 30%), linear-gradient(180deg, rgba(18,20,30,0.56), rgba(9,10,16,0.46))` : `radial-gradient(circle at 12% 0%, ${orbitColor}18, transparent 34%), linear-gradient(180deg, rgba(17,17,22,0.88), rgba(12,12,18,0.84))`,
      backdropFilter: isMobile ? 'blur(24px) saturate(1.2)' : 'blur(18px) saturate(1.08)',
      borderColor: isMobile ? `${orbitColor}22` : 'rgba(255,255,255,0.1)',
      boxShadow: isMobile ? `0 16px 42px rgba(0,0,0,0.32), 0 0 28px ${orbitColor}0d, inset 0 1px 0 rgba(255,255,255,0.07)` : '0 18px 40px rgba(0,0,0,0.35)',
    }}>{controls}</div>;
}
