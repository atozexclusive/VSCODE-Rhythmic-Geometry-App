import { modulationExportLayout } from '../lib/modulationExportLayout';
import { preserveTransitionRiffSettings } from '../lib/riffModulationTransition';
import { riffBarRingProgress } from '../lib/riffBarRing';
import { fitModulationSequence, modulationExportStudyAt, modulationSequenceWindows, type ModulationExportSequence, type ModulationTransitionPlan } from '../lib/modulationSequenceExport';
import { morphSequenceDuration, morphSequenceStudyAt } from '../lib/morphSequence';
import { transformedRiffEvents } from '../lib/riffTransformTiming';
import { drawSubdivisionImpact, impactRemaining as getImpactRemaining, getVoiceImpactIntensity, drawVoiceImpactBloom, REFERENCE_BEAT_FLASH_DURATION, riffAttackDuration } from '../lib/riffImpact';
import { modulationSubdivisionEvents, modulationClickEvents, modulationRelationship, modulationPlaybackStage, modulationShapeLayout } from '../lib/riffModulation';
import { hitsRiffShape } from '../lib/riffShapeHit';
import { drawRiffModulationGeometry } from '../lib/riffModulationCanvas';
import { morphGroupCounts, riffStepPosition, riffMorphCaption } from '../lib/riffMorph';
import CanvasEditorDialog from './CanvasEditorDialog';
import { createPortal } from 'react-dom';
import { drawRhythmContour } from '../lib/rhythmContour';
import { advanceRiffPlaybackClock } from '../lib/riffPlaybackClock';
import DenseRiffStepEditor from './DenseRiffStepEditor';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useIsMobile } from '../hooks/use-mobile';
import {
  DEFAULT_RIFF_DISPLAY_SETTINGS,
  drawCanvasDisplayBackground,
  getEffectiveInnerClockMode,
  getInnerClockRiffProgress,
  getInnerClockPickupSteps,
  getCanvasGlowMultiplier,
  getCanvasInactiveAlpha,
  getCanvasLineAlpha,
  type CanvasDisplaySettings,
} from '../lib/canvasDisplayThemes';
import {
  findRiffCycleHit,
  getDenseRiffNodeScale,
  getDenseRiffLabelStride,
  getRiffGroupingArc,
  getTwoPointRiffShape,
  getReferenceStepPoint,
  getRiffCycleCanvasMetrics,
} from '../lib/riffCycleLayout';
import {
  canEditRiffStep,
  getDisplayStepCount,
  getEffectiveRiffStepStateAtReferenceStep,
  getEffectiveBackbeatStepPositionsAtReferenceStep,
  getEffectiveResetBarCount,
  getLandingStepCount,
  getLandingWindowLength,
  getLandingSlotAtReferenceStep,
  getPhraseProgressAtReferenceProgress,
  getRiffPhrasePoints,
  getReferenceStepsPerBar,
  getReferenceStepsPerBeat,
  getReferenceStepsPerSecond,
  getResetStepCount,
  getRiffSequencePhrases,
  getRiffSequenceStateAtReferenceStep,
  getRiffSequenceTimeline,
  getRiffVoiceEventsForCell,
  isRiffVoiceEventAtStep,
  getRiffVoiceRepeatInterval,
  getLastRiffVoiceRepeatStep,
  getLastRiffVoiceCycleCompletion,
  getRiffStepIndexAtReferenceStep,
  getVisibleRiffPhraseAtReferenceStep,
  getVisibleRiffReferenceAtReferenceStep,
  isBackbeatStep,
  isForcedResetAtReferenceStep,
  isPhraseRestartAtReferenceStep,
  isReferenceBeatStart,
  isRiffSequenceBarBoundaryAtReferenceStep,
  type RiffCycleStudy,
  type RiffCycleViewMode,
  type RiffSequenceCellLabel,
  type RiffVoiceEvent,
  type RiffVoiceInstrument,
} from '../lib/riffCycleStudy';
import {
  addAudioToCanvasStream,
  CANVAS_RECORDING_FRAME_RATE,
  CANVAS_RECORDING_VIDEO_BITS_PER_SECOND,
  getCanvasRecordingFormat,
  prepareCanvasRecordingDownload,
  recordMediaRecorderForDuration,
  CANVAS_EXPORT_PREROLL_SECONDS,
  SHORTS_EXPORT_POINT_SCALE,
  VIDEO_EXPORT_SIZES,
  type VideoExportAspect,
  type VideoExportDuration,
} from '../lib/videoExport';
import {
  createRiffCycleExportAudioStream,
  getRiffPlaybackVoiceEvents,
  triggerBarMarkerCue,
  triggerBackbeatAccent,
  triggerReferencePulse,
  triggerModulationPulse,
  triggerResetCue,
  triggerRiffPulse,
  triggerRiffVoiceInstrument, prepareLowGuitar, playLowGuitar, silenceLowGuitar, guitarSettingsAtStep,
  triggerSubdivisionPulse,
} from '../lib/riffCycleAudio';

const TAU = Math.PI * 2;
const BAR_MARKER_FLASH_DURATION = 520;


interface RiffCyclePlaybackState {
  referenceProgress: number;
  lastTimestamp: number | null;
  previousReferenceStep: number;
  wasPlaying: boolean;
}

interface RiffCycleCanvasProps {
  study: RiffCycleStudy;
  selectedStep: number | null;
  restartToken: number;
  viewModeOverride?: RiffCycleViewMode;
  landingReferenceOverlayMode?: 'auto' | 'always' | 'off';
  layoutTopInset?: number;
  layoutBottomInset?: number;
  dockCellStripAboveControls?: boolean;
  laneWindowStartStep?: number;
  laneWindowStepCount?: number;
  endingCycleGuideBarCount?: number;
  displaySettings?: CanvasDisplaySettings;
  presentationMode?: boolean;
  playbackStateRef?: MutableRefObject<RiffCyclePlaybackState>;
  playbackDriver?: boolean;
  audioEnabled?: boolean;
  overlayEditMode?: boolean;
  voiceEditMode?: boolean;
  onCloseVoices?: () => void;
  selectedVoiceInstrument?: RiffVoiceInstrument;
  selectedSequenceCellLabel?: RiffSequenceCellLabel;
  selectedSequencePhraseIndex?: number;
  onReferenceStepChange?: (referenceStep: number) => void;
  externalCanvasRef?: MutableRefObject<HTMLCanvasElement | null>;
  shapeEditor?: ReactNode;
  modulationSequenceRef?: MutableRefObject<ModulationExportSequence | null>;
  guideEditorOpen?: boolean;
  closeShapeEditor?: boolean;
  shapeEditorGuideActive?: boolean;
  onShapeEditorOpen?: () => void;
  onRequestShapeEditor?: () => void;
  shapeColorControl?: ReactNode;
  onSetMorphGroup?: (group:number,count:number)=>void;
  shapeHeaderActions?: ReactNode;
  onSelectStep: (stepIndex: number | null) => void;
  onSetStepActive: (stepIndex: number, active: boolean) => void;
  onToggleAccent: (stepIndex: number) => void;
  onAddDetachedNote?: (stepIndex: number) => void;
  onToggleMeterBeat?: (beat: number) => void;
  onTogglePulseLayerStep?: (stepIndex: number) => void;
  onToggleVoiceBeat?: (beatIndex: number) => void;
  onToggleVoiceSubdivision?: (stepIndex: number) => void;
  onToggleVoiceReferenceSubdivision?: (stepIndex: number) => void;
  onSetLandingStepActive: (slotIndex: number, active: boolean) => void;
  onToggleLandingAccent: (slotIndex: number) => void;
  className?: string;
}

interface LandingReferenceOverlayPoint {
  phraseIndex: number;
  landingSlot: number | null;
  active: boolean;
  accented: boolean;
  overridden: boolean;
  headVisible: boolean;
  overlayed: boolean;
  overlayState: RiffCycleStudy['overlay']['steps'][number];
  point: {
    index: number;
    angle: number;
    active: boolean;
    accented: boolean;
    x: number;
    y: number;
  };
}

const voiceIconImages = new Map<RiffVoiceInstrument, HTMLImageElement>();

function getVoiceIconImage(instrument: RiffVoiceInstrument): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let image = voiceIconImages.get(instrument);
  if (!image) {
    image = new Image();
    image.src = `/voice-icons/${instrument}.png`;
    voiceIconImages.set(instrument, image);
  }
  return image;
}

function drawRiffVoiceIcon(
  ctx: CanvasRenderingContext2D,
  instrument: RiffVoiceInstrument,
  x: number,
  y: number,
  size: number,
): void {
  const image = getVoiceIconImage(instrument);
  if (image?.complete && image.naturalWidth > 0) {
    ctx.drawImage(image, x - size / 2, y - size / 2, size, size);
    return;
  }

  ctx.fillStyle = instrument === 'cymbal' ? '#E7B84B' : '#7FD7FF';
  ctx.beginPath();
  ctx.arc(x, y, size * 0.34, 0, TAU);
  ctx.fill();
}

function getVoiceImpactKey(event: RiffVoiceEvent): string {
  return `${event.cellLabel ?? 'riff'}:${event.voice}:${event.surface}:${event.index}:${event.instrument}`;
}


type RiffCanvasPoint = {
  index: number;
  angle: number;
  active: boolean;
  accented: boolean;
  x: number;
  y: number;
};

type RiffCellStripPhraseEntry = {
  label: RiffSequenceCellLabel;
  displayName: string;
  color: string;
  suffix: string | null;
  sequenceIndex: number;
};

type RiffCellStripPhrase = {
  id: string;
  repeatCount: number;
  entries: RiffCellStripPhraseEntry[];
};

function getRiffCellStripPhrases(study: RiffCycleStudy): RiffCellStripPhrase[] {
  const cells = study.riffCells ?? [];
  const validLabels = new Set(cells.map((cell) => cell.label));
  const sequenceSource = Array.isArray(study.riffSequence) ? study.riffSequence : [];
  const sequence = sequenceSource
    .map((label) => label.toUpperCase() as RiffSequenceCellLabel)
    .filter((label) => validLabels.has(label))
    .slice(0, 24);
  const normalizedSequence = sequence;
  const phrases = getRiffSequencePhrases(study);
  const sequenceBarsMode = study.riffSequenceBarsMode === 'per-cell' ? 'per-cell' : 'global';
  let cursor = 0;

  return phrases
    .map((phrase, phraseIndex) => {
      const startIndex = cursor;
      const endIndex = Math.min(normalizedSequence.length, startIndex + phrase.entryCount);
      const entries = normalizedSequence.slice(startIndex, endIndex).map((label, indexOffset) => {
        const sequenceIndex = startIndex + indexOffset;
        const cell = cells.find((candidate) => candidate.label === label);
        const durationMode =
          study.riffSequenceEntryDurationModes?.[sequenceIndex] === 'bars' ? 'bars' : 'patterns';
        const rawValue =
          durationMode === 'bars'
            ? study.riffSequenceEntryBars?.[sequenceIndex] ?? study.riffSequenceBars ?? 1
            : study.riffSequenceEntryRepeats?.[sequenceIndex] ?? 1;
        const value = Math.max(1, Math.round(rawValue));
        const suffix =
          sequenceBarsMode === 'per-cell' ? (durationMode === 'bars' ? `${value}B` : `x${value}`) : null;

        return {
          label,
          displayName: cell?.name?.trim() || label,
          color: cell?.color ?? study.riff.color,
          suffix,
          sequenceIndex,
        };
      });
      cursor = endIndex;
      return {
        id: phrase.id || `phrase-${phraseIndex + 1}`,
        repeatCount: Math.max(1, Math.round(phrase.repeatCount || 1)),
        entries,
      };
    });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function drawTriangleMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size, y - size * 1.45);
  ctx.lineTo(x + size, y - size * 1.45);
  ctx.closePath();
}

function drawDiamondMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size, y);
  ctx.closePath();
}

function getPulseLayerPoint(
  centerX: number,
  centerY: number,
  radius: number,
  stepIndex: number,
  stepCount: number,
): { x: number; y: number; angle: number } {
  const angle = -Math.PI / 2 + (stepIndex / Math.max(1, stepCount)) * TAU;
  return {
    x: centerX + Math.cos(angle) * radius,
    y: centerY + Math.sin(angle) * radius,
    angle,
  };
}

function formatSubdivisionCountLabel(stepIndex: number, stepsPerBeat: number): string {
  const normalizedStepsPerBeat = Math.max(1, Math.round(stepsPerBeat || 1));
  const beat = Math.floor(stepIndex / normalizedStepsPerBeat) + 1;
  const subdivisionIndex = ((stepIndex % normalizedStepsPerBeat) + normalizedStepsPerBeat) % normalizedStepsPerBeat;

  if (normalizedStepsPerBeat === 2) {
    return subdivisionIndex === 0 ? String(beat) : '&';
  }
  if (normalizedStepsPerBeat === 3) {
    return subdivisionIndex === 0 ? String(beat) : subdivisionIndex === 1 ? '&' : 'a';
  }
  if (normalizedStepsPerBeat === 4) {
    const labels = ['', 'e', '&', 'a'];
    return subdivisionIndex === 0 ? String(beat) : labels[subdivisionIndex] ?? String(subdivisionIndex + 1);
  }
  if (normalizedStepsPerBeat === 5) {
    return subdivisionIndex === 0 ? String(beat) : String(subdivisionIndex + 1);
  }
  if (normalizedStepsPerBeat === 8) {
    const labels = ['', 'e', '&', 'a', '+', '+e', '+&', '+a'];
    return subdivisionIndex === 0 ? String(beat) : labels[subdivisionIndex] ?? String(subdivisionIndex + 1);
  }

  return subdivisionIndex === 0 ? String(beat) : String(subdivisionIndex + 1);
}


function getBarMarkerIntervalBarCount(study: RiffCycleStudy): number | null {
  const markerInterval = study.barMarkerInterval ?? 'none';
  if (markerInterval === 'none') {
    return null;
  }
  if (markerInterval === 'pattern') {
    return null;
  }
  return markerInterval;
}

function isBarMarkerCueStep(study: RiffCycleStudy, referenceStep: number): boolean {
  if ((study.barMarkerInterval ?? 'none') === 'pattern') {
    const riffStepCount = Math.max(1, Math.round(study.riff.stepCount || 1));
    const resetStepCount = getResetStepCount(study);
    const stepWithinReturn =
      resetStepCount == null
        ? referenceStep
        : ((referenceStep % resetStepCount) + resetStepCount) % resetStepCount;
    return stepWithinReturn % riffStepCount === 0;
  }

  const stepsPerBar = getReferenceStepsPerBar(study.reference);
  if (stepsPerBar <= 0 || referenceStep % stepsPerBar !== 0) {
    return false;
  }
  const interval = getBarMarkerIntervalBarCount(study);
  if (interval == null) {
    return false;
  }
  const barIndex = Math.floor(referenceStep / stepsPerBar);
  return barIndex % interval === 0;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const next = x % y;
    x = y;
    y = next;
  }
  return x || 1;
}

function getFreeResolutionBarCount(study: RiffCycleStudy): number {
  const phraseSteps = Math.max(1, Math.round(study.riff.stepCount || 1));
  const stepsPerBar = Math.max(1, getReferenceStepsPerBar(study.reference));
  return Math.max(1, phraseSteps / gcd(phraseSteps, stepsPerBar));
}

function getFreeResolutionStepCount(study: RiffCycleStudy): number {
  return getFreeResolutionBarCount(study) * Math.max(1, getReferenceStepsPerBar(study.reference));
}

function isFreeResolutionAtReferenceStep(study: RiffCycleStudy, referenceStep: number): boolean {
  if (getResetStepCount(study) != null || referenceStep <= 0) {
    return false;
  }
  return referenceStep % getFreeResolutionStepCount(study) === 0;
}

function getVisibleBarNumber(study: RiffCycleStudy, barIndex: number): number {
  const resetBarCount = getEffectiveResetBarCount(study);
  if (resetBarCount == null) {
    const barCount = getFreeResolutionBarCount(study);
    const normalizedBarIndex = ((barIndex % barCount) + barCount) % barCount;
    return normalizedBarIndex + 1;
  }
  if (resetBarCount <= 0) {
    return barIndex + 1;
  }
  const normalizedBarIndex = ((barIndex % resetBarCount) + resetBarCount) % resetBarCount;
  return normalizedBarIndex + 1;
}

function isVisibleBarCycleStart(study: RiffCycleStudy, barIndex: number): boolean {
  const resetBarCount = getEffectiveResetBarCount(study);
  const barCount =
    resetBarCount == null
      ? getFreeResolutionBarCount(study)
      : Math.max(1, resetBarCount);
  return ((barIndex % barCount) + barCount) % barCount === 0;
}

function shouldUseAbsoluteLaneWindow(study: RiffCycleStudy): boolean {
  if (study.viewMode !== 'unwrapped') {
    return false;
  }
  const resetBarCount = getEffectiveResetBarCount(study);
  return resetBarCount == null || resetBarCount > Math.max(1, study.reference.barCountForDisplay);
}

function getEffectiveLaneWindowStartStep(
  study: RiffCycleStudy,
  currentAbsoluteReferenceStep: number,
  laneWindowStartStep?: number,
  laneWindowStepCount?: number,
): number | undefined {
  if (laneWindowStartStep != null) {
    return laneWindowStartStep;
  }

  const displayStepCount = getDisplayStepCount(study);
  const visibleStepCount = Math.max(
    1,
    Math.min(displayStepCount, Math.floor(laneWindowStepCount ?? displayStepCount)),
  );

  if (!shouldUseAbsoluteLaneWindow(study)) {
    if (visibleStepCount >= displayStepCount) {
      return undefined;
    }
    const currentDisplayReferenceStep =
      ((currentAbsoluteReferenceStep % displayStepCount) + displayStepCount) %
      displayStepCount;
    const maxStart = Math.max(0, displayStepCount - visibleStepCount);
    return Math.min(
      maxStart,
      Math.floor(currentDisplayReferenceStep / visibleStepCount) * visibleStepCount,
    );
  }

  return Math.floor(Math.max(0, currentAbsoluteReferenceStep) / visibleStepCount) * visibleStepCount;
}

export default function RiffCycleCanvas({
  study,
  selectedStep,
  restartToken,
  viewModeOverride,
  landingReferenceOverlayMode = 'auto',
  layoutTopInset = 0,
  layoutBottomInset = 0,
  dockCellStripAboveControls = false,
  laneWindowStartStep,
  laneWindowStepCount,
  endingCycleGuideBarCount,
  displaySettings = DEFAULT_RIFF_DISPLAY_SETTINGS,
  presentationMode = false,
  playbackStateRef,
  playbackDriver = true,
  audioEnabled = true,
  overlayEditMode = false,
  voiceEditMode = false,
  onCloseVoices,
  selectedVoiceInstrument,
  selectedSequenceCellLabel,
  selectedSequencePhraseIndex = 0,
  onReferenceStepChange,
  externalCanvasRef,
  onSelectStep,
  shapeEditor,
  modulationSequenceRef,
  guideEditorOpen,
  closeShapeEditor = false,
  shapeEditorGuideActive = false,
  onShapeEditorOpen,
  onRequestShapeEditor,
  shapeColorControl,
  shapeHeaderActions,
  onSetMorphGroup,
  onSetStepActive,
  onToggleAccent,
  onAddDetachedNote,
  onToggleMeterBeat,
  onTogglePulseLayerStep,
  onToggleVoiceBeat,
  onToggleVoiceSubdivision,
  onToggleVoiceReferenceSubdivision,
  onSetLandingStepActive,
  onToggleLandingAccent,
  className,
}: RiffCycleCanvasProps) {
  const morphPress=useRef<{index:number;x:number;y:number;timer:number;held:boolean}|null>(null);
  useEffect(()=>()=>{if(morphPress.current)window.clearTimeout(morphPress.current.timer);},[]);
  const [editingMorphGroup,setEditingMorphGroup]=useState<number|null>(null);
  const [shapeEditorOpen, setShapeEditorOpen] = useState(false);
  const requestShapeEditor = useCallback(() => {
    if (onRequestShapeEditor) onRequestShapeEditor();
    else {
      onShapeEditorOpen?.();
      setShapeEditorOpen(true);
    }
  }, [onRequestShapeEditor, onShapeEditorOpen]);
  useEffect(() => { if (closeShapeEditor) setShapeEditorOpen(false); }, [closeShapeEditor]);
  useEffect(() => { if (guideEditorOpen !== undefined) setShapeEditorOpen(false); }, [guideEditorOpen]);
  const shapePress = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const [denseCenter, setDenseCenter] = useState<number | null>(null);
  const closeDenseEditor = useCallback(() => setDenseCenter(null), []);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const studyRef = useRef(study);
  const selectedStepRef = useRef(selectedStep);
  const hoveredStepRef = useRef<number | null>(null);
  const localPlaybackStateRef = useRef<RiffCyclePlaybackState>({
    referenceProgress: 0,
    lastTimestamp: null,
    previousReferenceStep: 0,
    wasPlaying: study.playing,
  });
  const resetFlashUntilRef = useRef(0);
  const referenceBeatFlashUntilRef = useRef(0);
  const referenceBeatFlashStepRef = useRef<number | null>(null);
  const referenceBeatFlashBeatRef = useRef<number | null>(null);
  const barMarkerFlashUntilRef = useRef(0);
  const barMarkerFlashStepRef = useRef<number | null>(null);
  const riffAttackUntilRef = useRef<number[]>([]);
  const voiceImpactUntilRef = useRef<Map<string, number>>(new Map());
  const laneAttackUntilRef = useRef(0);
  const laneAttackReferenceStepRef = useRef<number | null>(null);
  const restartInitializedRef = useRef(false);
  const isMobile = useIsMobile();
  const isMobileRef = useRef(isMobile);
  const layoutTopInsetRef = useRef(layoutTopInset);
  const layoutBottomInsetRef = useRef(layoutBottomInset);
  const baseLayoutBottomInsetRef = useRef(layoutBottomInset);
  const dockCellStripRef = useRef(false);
  const laneWindowStartStepRef = useRef(laneWindowStartStep);
  const laneWindowStepCountRef = useRef(laneWindowStepCount);
  const endingCycleGuideBarCountRef = useRef(endingCycleGuideBarCount);
  const displaySettingsRef = useRef(displaySettings);
  const presentationModeRef = useRef(presentationMode);
  const voiceEditModeRef = useRef(voiceEditMode);
  const playbackStateHandleRef = useRef(playbackStateRef ?? localPlaybackStateRef);
  const playbackDriverRef = useRef(playbackDriver);
  const followingGuitar = !!study.lowGuitar && !study.modulation && !study.morph;
  useEffect(() => {
    if (!followingGuitar) return;
    void prepareLowGuitar().catch(() => {});
  }, [followingGuitar]);
  useEffect(() => {
    if (followingGuitar && study.playing && study.soundEnabled && study.riff.soundEnabled && audioEnabled) {
      return silenceLowGuitar;
    }
  }, [followingGuitar, study.playing, study.soundEnabled, study.riff.soundEnabled, audioEnabled, restartToken]);
  const audioEnabledRef = useRef(audioEnabled);
  const overlayEditModeRef = useRef(overlayEditMode);
  const selectedSequencePhraseIndexRef = useRef(selectedSequencePhraseIndex);
  const exportVideoSizeRef = useRef<{ width: number; height: number } | null>(null);
  const liveModulationSequenceRef = useRef(modulationSequenceRef);
  liveModulationSequenceRef.current = modulationSequenceRef;
  const modulationExportRef = useRef<ModulationExportSequence | null>(null);
  const exportRecordingActiveRef = useRef(false);
  const onReferenceStepChangeRef = useRef(onReferenceStepChange);
  const activePointerIdRef = useRef<number | null>(null);
  const paintActiveRef = useRef<boolean | null>(null);
  const paintedStepsRef = useRef<Set<number>>(new Set());
  const pendingLongPressRef = useRef<{
    pointerId: number;
    stepIndex: number;
    landingSlot: number | null;
    x: number;
    y: number;
    nextActive: boolean;
    longPressed: boolean;
  } | null>(null);
  const longPressTimeoutRef = useRef<number | null>(null);
  const commandClickTimeoutRef = useRef<number | null>(null);
  const resolvedStudy =
    viewModeOverride == null ? study : { ...study, viewMode: viewModeOverride };

  studyRef.current = resolvedStudy;

  useEffect(() => () => {
    if (commandClickTimeoutRef.current != null) {
      window.clearTimeout(commandClickTimeoutRef.current);
    }
  }, []);
  selectedStepRef.current = selectedStep;
  isMobileRef.current = isMobile;
  layoutTopInsetRef.current = layoutTopInset;
  dockCellStripRef.current = dockCellStripAboveControls && resolvedStudy.riffSequenceEnabled && displaySettings.showCellStrip !== false;
  baseLayoutBottomInsetRef.current = layoutBottomInset;
  layoutBottomInsetRef.current = layoutBottomInset + (dockCellStripRef.current ? resolvedStudy.viewMode === 'unwrapped' ? 100 : 44 : 0);
  laneWindowStartStepRef.current = laneWindowStartStep;
  laneWindowStepCountRef.current = laneWindowStepCount;
  endingCycleGuideBarCountRef.current = endingCycleGuideBarCount;
  displaySettingsRef.current = displaySettings;
  presentationModeRef.current = presentationMode;
  voiceEditModeRef.current = voiceEditMode;
  playbackStateHandleRef.current = playbackStateRef ?? localPlaybackStateRef;
  playbackDriverRef.current = playbackDriver;
  audioEnabledRef.current = audioEnabled;
  overlayEditModeRef.current = overlayEditMode;
  selectedSequencePhraseIndexRef.current = selectedSequencePhraseIndex;
  onReferenceStepChangeRef.current = onReferenceStepChange;

  const draw = useCallback((exportSnapshot = false) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const exportVideoSize = exportVideoSizeRef.current;
    const rect = exportVideoSize ?? canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const rawDpr = window.devicePixelRatio || 1;
    const dpr = exportVideoSize ? 1 : Math.min(rawDpr, isMobileRef.current ? 1.75 : 2);
    const nextWidth = Math.round(rect.width * dpr);
    const nextHeight = Math.round(rect.height * dpr);

    if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
      canvas.width = nextWidth;
      canvas.height = nextHeight;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sequence = modulationExportRef.current ?? (!exportRecordingActiveRef.current ? liveModulationSequenceRef.current?.current : null);
    const currentStudy = sequence
      ? {...preserveTransitionRiffSettings(modulationExportStudyAt(sequence, playbackStateHandleRef.current.current.referenceProgress), studyRef.current), playing:studyRef.current.playing}
      : exportRecordingActiveRef.current ? morphSequenceStudyAt(studyRef.current, playbackStateHandleRef.current.current.referenceProgress) : studyRef.current;
    const currentDisplaySettings = displaySettingsRef.current;
    const currentHoveredStep = isMobileRef.current ? null : hoveredStepRef.current;
    const exportLayoutMode = Boolean(exportVideoSize);
    const portraitExportMode = Boolean(
      exportVideoSize && exportVideoSize.height > exportVideoSize.width,
    );
    const landscapeExportMode = Boolean(
      exportVideoSize && exportVideoSize.width > exportVideoSize.height,
    );
    const exportRecordingMode = exportRecordingActiveRef.current;
    // Keep Creator’s quieter live labels; exports use the production appearance.
    const subtleLiveLabels = !exportLayoutMode && !exportSnapshot;
    const pointScale = portraitExportMode
      ? SHORTS_EXPORT_POINT_SCALE * 1.16
      : exportLayoutMode
        ? 1.12
        : 1;
    const shellScale = portraitExportMode ? 1.45 : exportLayoutMode ? 1.12 : 1;
    const exportLabelScale = portraitExportMode ? 1.55 : exportLayoutMode ? 1.12 : 1;
    const exportSidePadding = portraitExportMode
      ? 96
      : exportLayoutMode
        ? 140
        : undefined;
    const lineAlpha = getCanvasLineAlpha(currentDisplaySettings);
    const inactiveAlpha = getCanvasInactiveAlpha(currentDisplaySettings);
    const circularPhraseBoundsActive = Boolean(currentStudy.showPhraseGroupings);
    const glowMultiplier = getCanvasGlowMultiplier(
      currentDisplaySettings,
      presentationModeRef.current,
    );

    ctx.clearRect(0, 0, rect.width, rect.height);
    drawCanvasDisplayBackground(ctx, rect.width, rect.height, currentDisplaySettings, {
      presentationMode: presentationModeRef.current,
      seed: 47,
      // Preserve theme color and star detail at compressed export resolution.
      hideBackdropBloom: exportLayoutMode || exportRecordingMode || exportSnapshot,
      exportBackground: exportLayoutMode || exportRecordingMode || exportSnapshot,
    });

    const playbackState = playbackStateHandleRef.current.current;
    const referenceProgress = playbackState.referenceProgress;
    const meterAbsoluteReferenceStep = Math.floor(referenceProgress);
    const riffReferenceProgress = (currentStudy.morph || currentStudy.modulation) ? referenceProgress : getInnerClockRiffProgress(currentDisplaySettings, referenceProgress, getReferenceStepsPerBar(currentStudy.reference));
    const currentAbsoluteReferenceStep = Math.floor(riffReferenceProgress);
    const visibleReference = getVisibleRiffReferenceAtReferenceStep(
      currentStudy,
      currentAbsoluteReferenceStep,
    );
    const renderStudy =
      visibleReference === currentStudy.reference
        ? currentStudy
        : {
            ...currentStudy,
            reference: visibleReference,
          };
    const totalDisplaySteps = getDisplayStepCount(renderStudy);
    const resetStepCount = getResetStepCount(currentStudy);
    const effectiveLaneWindowStartStep = getEffectiveLaneWindowStartStep(
      currentStudy,
      currentAbsoluteReferenceStep,
      laneWindowStartStepRef.current,
      laneWindowStepCountRef.current,
    );
    const metrics = getRiffCycleCanvasMetrics(
      renderStudy,
      rect.width,
      rect.height,
      isMobileRef.current || portraitExportMode,
      layoutTopInsetRef.current,
      exportRecordingMode || exportLayoutMode || exportSnapshot ? baseLayoutBottomInsetRef.current : layoutBottomInsetRef.current,
      effectiveLaneWindowStartStep,
      laneWindowStepCountRef.current,
      {
        exportLayout: exportRecordingMode || exportLayoutMode || exportSnapshot,
        sidePadding: exportSidePadding,
        radiusScale: landscapeExportMode
          ? 0.82
          : portraitExportMode && renderStudy.reference.numerator === 3
            ? 1.15
            : undefined,
      },
    );
    if (currentStudy.modulation) {
      const showCaptions = !isMobileRef.current;
      if (exportLayoutMode || exportRecordingMode || exportSnapshot) {
        const layout = modulationExportLayout(rect.width, rect.height, showCaptions);
        ctx.save();
        ctx.scale(layout.scale, layout.scale);
        drawRiffModulationGeometry(ctx, currentStudy, referenceProgress, layout.metrics, glowMultiplier, false,
          riffReferenceProgress, undefined, showCaptions, { clockBased: true, labelScale: layout.labelScale });
        ctx.restore();
      } else {
        drawRiffModulationGeometry(ctx, currentStudy, referenceProgress, metrics, glowMultiplier, true,
          riffReferenceProgress, riffAttackUntilRef.current, showCaptions);
      }
      return;
    }
    const stepsPerBar = getReferenceStepsPerBar(renderStudy.reference);
    const stepsPerBeat = getReferenceStepsPerBeat(renderStudy.reference);
    const pulseLayerSteps = Array.from(
      { length: Math.max(1, stepsPerBar) },
      (_, index) => currentStudy.pulseLayerSteps?.[index] ?? true,
    );
    const manualSubdivisionGuideMode =
      currentDisplaySettings.subdivisionGuide ??
      (currentDisplaySettings.subdivisionGrid ? 'subdivisions' : 'off');
    const subdivisionGuideAutomation = currentDisplaySettings.subdivisionGuideAutomation;
    const currentSubdivisionGuideBar = Math.floor(meterAbsoluteReferenceStep / Math.max(1, stepsPerBar));
    const subdivisionGuideMode =
      subdivisionGuideAutomation?.enabled
        ? subdivisionGuideAutomation.modes[
            Math.floor(currentSubdivisionGuideBar / Math.max(1, subdivisionGuideAutomation.cycleBars)) %
              subdivisionGuideAutomation.modes.length
          ] ?? manualSubdivisionGuideMode
        : manualSubdivisionGuideMode;
    const subdivisionGuideVisible = subdivisionGuideMode !== 'off';
    const denseReferenceMeter = renderStudy.reference.numerator > 32;
    const meterSubdivisionMarksVisible =
      !currentStudy.morph && subdivisionGuideVisible && !(currentStudy.pulseLayerVisible && currentStudy.pulseLayerEnabled) && !denseReferenceMeter;
    const subdivisionSpokesVisible = subdivisionGuideMode === 'subdivisions';
    const innerClockMode = currentStudy.morph ? 'full' : getEffectiveInnerClockMode(
      currentDisplaySettings,
      Math.floor(referenceProgress),
      getReferenceStepsPerBar(currentStudy.reference),
    );
    const innerClockVisible = innerClockMode !== 'off';
    const showingPickup = referenceProgress < getInnerClockPickupSteps(currentDisplaySettings, getReferenceStepsPerBar(currentStudy.reference));
    const innerClockMotionVisible = innerClockMode === 'full';
    const currentReferenceStep =
      ((currentAbsoluteReferenceStep % totalDisplaySteps) + totalDisplaySteps) % totalDisplaySteps;
    const currentLaneReferenceStep =
      shouldUseAbsoluteLaneWindow(currentStudy) ? currentAbsoluteReferenceStep : currentReferenceStep;
    const stepWithinBar = ((referenceProgress % stepsPerBar) + stepsPerBar) % stepsPerBar;
    const referenceCursorPoint = getReferenceStepPoint(renderStudy, metrics, stepWithinBar);
    const phraseProgress = getPhraseProgressAtReferenceProgress(currentStudy, riffReferenceProgress);
    const visibleRiff = getVisibleRiffPhraseAtReferenceStep(
      currentStudy,
      currentAbsoluteReferenceStep,
    );
    const activeRiffColor = visibleRiff.color;
    const nodeScale = getDenseRiffNodeScale(visibleRiff.stepCount, metrics.innerRadius, pointScale);
    // Give dense patterns a clearer node head without enlarging the surrounding glow and ring spacing.
    const nodeHeadScale = nodeScale * (visibleRiff.stepCount > 60
      ? 1 + 0.9 * Math.exp(-Math.pow((visibleRiff.stepCount - 95) / 18, 2))
      : 1);
    const denseReadability = Math.min(1, Math.max(0, (visibleRiff.stepCount - 60) / 30));
    const nodeLabelScale = visibleRiff.stepCount > 60 ? Math.max(0.8, nodeHeadScale / pointScale) : 1;
    const labelStride = getDenseRiffLabelStride(visibleRiff.stepCount, metrics.innerRadius, nodeLabelScale * exportLabelScale);

    const sequenceState = getRiffSequenceStateAtReferenceStep(
      currentStudy,
      currentAbsoluteReferenceStep,
    );
    const sequenceTimeline = currentStudy.riffSequenceEnabled
      ? getRiffSequenceTimeline(currentStudy)
      : null;
    const phraseAngle =
      -Math.PI / 2 +
      ((currentStudy.riff.rotationOffset % 360) / 360) * TAU +
      (phraseProgress / visibleRiff.stepCount) * TAU;
    const phraseCursorPoint = {
      x: metrics.circleCenterX + Math.cos(phraseAngle) * metrics.innerRadius,
      y: metrics.circleCenterY + Math.sin(phraseAngle) * metrics.innerRadius,
    };
    const riffPoints = visibleRiff.activeSteps.map((active, index) => {
      const angle =
        -Math.PI / 2 +
        ((currentStudy.riff.rotationOffset % 360) / 360) * TAU +
        riffStepPosition(currentStudy, index) * TAU;

      return {
        index,
        angle,
        active,
        accented: visibleRiff.accents[index] ?? false,
        x: metrics.circleCenterX + Math.cos(angle) * metrics.innerRadius,
        y: metrics.circleCenterY + Math.sin(angle) * metrics.innerRadius,
      };
    });
    const activeRiffPoints = riffPoints.filter((point) => currentStudy.morph ? point.accented : point.active);
    const carveViewActive = !currentStudy.morph && currentStudy.showStructureView;
    const contourIntensity =
      visibleRiff.stepCount >= 33
        ? 1
        : visibleRiff.stepCount >= 16
          ? 0.72
          : 0.54;
    const currentRiffStep = getRiffStepIndexAtReferenceStep(
      currentStudy,
      currentStudy.morph ? riffReferenceProgress : currentAbsoluteReferenceStep,
    );
    const currentRiffStepState = getEffectiveRiffStepStateAtReferenceStep(
      currentStudy,
      currentStudy.morph ? riffReferenceProgress : currentAbsoluteReferenceStep,
    );
    const currentRiffPoint = riffPoints[currentRiffStep] ?? null;
    const currentStepWithinBar =
      ((currentAbsoluteReferenceStep % stepsPerBar) + stepsPerBar) % stepsPerBar;
    const currentBarStartStep = currentAbsoluteReferenceStep - currentStepWithinBar;
    const activeBackbeatStepPositions = getEffectiveBackbeatStepPositionsAtReferenceStep(
      renderStudy,
      currentAbsoluteReferenceStep,
    );
    const outerReferenceHitHighlights = meterSubdivisionMarksVisible
      ? metrics.referencePerimeterPoints
          .map((point, index) => {
            const state = getEffectiveRiffStepStateAtReferenceStep(
              currentStudy,
              currentBarStartStep + index,
            );
            return state.active
              ? {
                  point,
                  index,
                  accented: state.accented,
                  current: index === currentStepWithinBar,
                }
              : null;
          })
          .filter(
            (
              entry,
            ): entry is {
              point: { x: number; y: number };
              index: number;
              accented: boolean;
              current: boolean;
            } => entry != null,
          )
      : [];
    const isFreeRestartMode = getResetStepCount(currentStudy) == null;
    const landingWindowLength = getLandingWindowLength(currentStudy);
    const normalizedStepWithinLandingWindow =
      ((currentAbsoluteReferenceStep % landingWindowLength) + landingWindowLength) %
      landingWindowLength;
    // Reveal the ending treatment only on the riff's final trip around the shape.
    // A short riff can repeat more than once inside the last meter bar, so using
    // that whole bar makes muted ending nodes disappear during earlier passes.
    const finalRiffPassStartStep = Math.max(
      0,
      landingWindowLength - Math.max(1, visibleRiff.stepCount),
    );
    const landingReferenceOverlayVisible =
      currentStudy.landingEditEnabled &&
      !isFreeRestartMode &&
      (landingReferenceOverlayMode === 'always' ||
        (landingReferenceOverlayMode === 'auto' &&
          normalizedStepWithinLandingWindow >= finalRiffPassStartStep));
    const landingReferenceStepStates: LandingReferenceOverlayPoint[] = landingReferenceOverlayVisible
      ? Array.from({ length: getLandingStepCount(currentStudy) }, (_, slotIndex) => {
          const referenceStep =
            landingWindowLength - getLandingStepCount(currentStudy) + slotIndex;
          const state = getEffectiveRiffStepStateAtReferenceStep(currentStudy, referenceStep);
          const point = riffPoints[state.phraseIndex];
          return point
            ? {
                ...state,
                point,
              }
            : null;
        }).filter((state): state is LandingReferenceOverlayPoint => state != null)
      : [];
    const landingReferenceStates = landingReferenceStepStates.filter((state) => state.active);
    const landingPointOverrides = new Map<number, LandingReferenceOverlayPoint>();
    landingReferenceStepStates.forEach((state) => {
      if (!state.overridden) {
        return;
      }
      const existing = landingPointOverrides.get(state.phraseIndex);
      if (!existing || !state.active) {
        landingPointOverrides.set(state.phraseIndex, state);
      }
    });
    const flashActive =
      typeof performance !== 'undefined' && performance.now() < resetFlashUntilRef.current;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const subdivisionRate = getReferenceStepsPerSecond(currentStudy.reference);
    const getSubdivisionImpactStrength = (index: number) => {
      if (!currentStudy.playing) return 0;
      const lastHit = index + Math.floor((referenceProgress - index) / stepsPerBar) * stepsPerBar;
      if (lastHit < 0) return 0;
      return getImpactRemaining((referenceProgress - lastHit) * 1000 / subdivisionRate, REFERENCE_BEAT_FLASH_DURATION);
    };
    const drawRiffSubdivision = (point: { x: number; y: number }, index: number, scale: number) => {
      const active = pulseLayerSteps[index] ?? true;
      ctx.save();
      ctx.beginPath();
      ctx.arc(point.x, point.y, (active ? 1.8 : 1.25) * scale, 0, TAU);
      ctx.fillStyle = active ? 'rgba(127,215,255,0.3)' : 'rgba(255,255,255,0.07)';
      ctx.strokeStyle = active ? 'rgba(174,227,255,0.48)' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = (active ? 0.95 : 0.7) * shellScale;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (active) drawSubdivisionImpact(ctx, point.x, point.y, getSubdivisionImpactStrength(index),
        '#7FD7FF', glowMultiplier, scale);
    };
    const selectedPoint =
      selectedStepRef.current == null ? null : riffPoints[selectedStepRef.current] ?? null;
    const phraseRestartSteps: number[] = [];
    for (let step = 0; step < metrics.totalDisplaySteps; step += 1) {
      if (isPhraseRestartAtReferenceStep(currentStudy, step)) {
        phraseRestartSteps.push(step);
      }
    }
    const latestLandingStep =
      [...phraseRestartSteps].reverse().find((step) => step <= currentReferenceStep) ??
      phraseRestartSteps[phraseRestartSteps.length - 1] ??
      0;
    const nextLandingStep =
      phraseRestartSteps.find((step) => step > currentReferenceStep) ?? phraseRestartSteps[0] ?? 0;

    riffAttackUntilRef.current.length = visibleRiff.stepCount;

    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${0.035 * lineAlpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(metrics.circleCenterX, metrics.topPadding - 10);
    ctx.lineTo(metrics.circleCenterX, metrics.circleCenterY + metrics.outerRadius + 16);
    ctx.stroke();
    ctx.restore();

    if (
      currentDisplaySettings.showCellStrip !== false &&
      sequenceState &&
      sequenceTimeline &&
      sequenceTimeline.entries.length > 0 &&
      (!currentStudy.riffSequenceChainEnabled ||
        currentStudy.playing ||
        (getRiffCellStripPhrases(currentStudy)[selectedSequencePhraseIndexRef.current]?.entries.length ?? 0) > 0)
    ) {
      const allStripPhrases = getRiffCellStripPhrases(currentStudy);
      const activePhraseIndex = allStripPhrases.findIndex((phrase) =>
        phrase.entries.some((entry) => entry.sequenceIndex === sequenceState.baseSequenceIndex),
      );
      const visiblePhraseIndex = currentStudy.playing
        ? Math.max(0, activePhraseIndex)
        : Math.max(
            0,
            Math.min(allStripPhrases.length - 1, selectedSequencePhraseIndexRef.current),
          );
      const stripPhrases = currentStudy.riffSequenceChainEnabled
        ? allStripPhrases.slice(visiblePhraseIndex, visiblePhraseIndex + 1)
        : allStripPhrases;
      const expandedBaseSequenceIndices = stripPhrases.flatMap((phrase) =>
        Array.from({ length: phrase.repeatCount }, () =>
          phrase.entries.map((entry) => entry.sequenceIndex),
        ).flat(),
      );
      const activeBaseSequenceIndex = sequenceState.baseSequenceIndex ??
        expandedBaseSequenceIndices[sequenceState.sequenceIndex] ??
        sequenceState.sequenceIndex;
      const chipHeight = exportLayoutMode ? 32 : 18;
      const chipRadius = exportLayoutMode ? 12 : 7;
      const chipGap = exportLayoutMode ? 7 : 4;
      const phrasePaddingX = exportLayoutMode ? 10 : 5;
      const plusWidth = exportLayoutMode ? 20 : 10;
      const plusLeftGap = exportLayoutMode ? 10 : 6;
      const plusRightGap = exportLayoutMode ? 8 : 5;
      const maxStripWidth = Math.min(
        rect.width - 32,
        portraitExportMode ? 760 : landscapeExportMode ? 1080 : 390,
      );
      const referenceShapeBottomY = Math.max(
        metrics.circleCenterY + metrics.innerRadius,
        ...metrics.referenceVertices.map((point) => point.y),
        ...metrics.referencePerimeterPoints.map((point) => point.y),
      );
      const bottomStripY = exportRecordingMode
        ? referenceShapeBottomY + (exportLayoutMode ? 70 : 52)
        : metrics.timelineRect
          ? Math.max(metrics.circleCenterY + metrics.outerRadius + 58, metrics.timelineRect.y - 20)
          : metrics.circleCenterY + metrics.outerRadius + 72;
      const liveStripOffsetY = !exportRecordingMode && !exportLayoutMode && !exportSnapshot ? 12 : 0;
      const originalStripY = Math.min(
        rect.height - metrics.bottomPadding - chipHeight - (exportLayoutMode ? 14 : 10),
        Math.max(metrics.topPadding + 8, bottomStripY),
      ) + liveStripOffsetY;
      // The live mobile toolbar occupies the bottom 50px. Keep the whole strip
      // and its title in a separate band above it; exports retain their layout.
      const stripY = dockCellStripRef.current && !exportRecordingMode && !exportLayoutMode && !exportSnapshot
        ? Math.max(metrics.topPadding + 20, rect.height - 82)
        : originalStripY;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${exportLayoutMode ? 17 : 8}px "SF Mono", "Fira Code", monospace`;
      ctx.fillStyle = exportLayoutMode ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.5)';
      ctx.shadowBlur = 0;
      ctx.fillText(
        `CELL ${sequenceState.cell.name?.trim() || sequenceState.cell.label} · ${sequenceState.cell.stepCount}`,
        metrics.circleCenterX,
        stripY - (exportLayoutMode ? 18 : 8),
      );

      ctx.font = `${exportLayoutMode ? 17 : 8.5}px "SF Mono", "Fira Code", monospace`;
      const entryPaddingX = exportLayoutMode ? 13 : 7;
      const repeatPaddingX = exportLayoutMode ? 10 : 6;
      const repeatGap = exportLayoutMode ? 8 : 5;
      const displayedPhrases: RiffCellStripPhrase[] = [];
      const phraseWidths: number[] = [];
      const showPhraseRepeatCounts = !currentStudy.riffSequenceChainEnabled;
      let stripWidth = 0;
      let hiddenPhraseCount = 0;

      const getEntryText = (entry: RiffCellStripPhraseEntry) =>
        entry.suffix ? `${entry.displayName} ${entry.suffix}` : entry.displayName;

      const measureEntryWidth = (entry: RiffCellStripPhraseEntry) =>
        Math.max(exportLayoutMode ? 46 : 24, ctx.measureText(getEntryText(entry)).width + entryPaddingX * 2);
      const entryFont = `${exportLayoutMode ? 17 : 8.5}px "SF Mono", "Fira Code", monospace`;
      const bracketFont = `${exportLayoutMode ? 20 : 10}px "SF Mono", "Fira Code", monospace`;
      const openBracketAdvance = exportLayoutMode ? 18 : 10;
      const closeBracketAdvance = exportLayoutMode ? 20 : 12;

      const measurePhraseWidth = (phrase: RiffCellStripPhrase, phraseIndex: number) => {
        const singlePhrase = phrase.entries.length === 1;
        const entryWidths = phrase.entries.map(measureEntryWidth);
        const repeatText = showPhraseRepeatCounts && phrase.repeatCount > 1 ? `${phrase.repeatCount}x` : '';
        const repeatWidth = repeatText
          ? ctx.measureText(repeatText).width + repeatPaddingX
          : 0;
        if (singlePhrase) {
          return (entryWidths[0] ?? 0) + (repeatText ? repeatGap + repeatWidth : 0);
        }
        const entriesWidth =
          entryWidths.reduce((sum, width) => sum + width, 0) +
          Math.max(0, entryWidths.length - 1) * chipGap;
        return (
          phrasePaddingX * 2 +
          openBracketAdvance +
          closeBracketAdvance +
          entriesWidth +
          (repeatText ? repeatGap + repeatWidth : 0)
        );
      };

      stripPhrases.forEach((phrase, phraseIndex) => {
        const phraseWidth = measurePhraseWidth(phrase, phraseIndex);
        const separatorWidth = displayedPhrases.length > 0 ? plusLeftGap + plusWidth + plusRightGap : 0;
        const nextWidth = stripWidth + separatorWidth + phraseWidth;
        if (nextWidth <= maxStripWidth || displayedPhrases.length === 0) {
          displayedPhrases.push(phrase);
          phraseWidths.push(phraseWidth);
          stripWidth = nextWidth;
        } else {
          hiddenPhraseCount += 1;
        }
      });

      const ellipsisWidth = hiddenPhraseCount > 0 ? (exportLayoutMode ? 34 : 18) : 0;
      const totalWidth = Math.min(maxStripWidth, stripWidth + ellipsisWidth);
      let drawX = metrics.circleCenterX - totalWidth / 2;

      displayedPhrases.forEach((phrase, phraseIndex) => {
        if (phraseIndex > 0) {
          drawX += plusLeftGap;
          ctx.fillStyle = 'rgba(255,255,255,0.34)';
          ctx.shadowBlur = 0;
          ctx.fillText('+', drawX + plusWidth / 2, stripY + chipHeight / 2);
          drawX += plusWidth + plusRightGap;
        }

        const phraseWidth = phraseWidths[phraseIndex] ?? measurePhraseWidth(phrase, phraseIndex);
        const singlePhrase = phrase.entries.length === 1;

        if (!singlePhrase) {
          drawRoundedRect(ctx, drawX, stripY - 2, phraseWidth, chipHeight + 4, chipRadius + 3);
          ctx.fillStyle = 'rgba(255,255,255,0.025)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.1)';
          ctx.lineWidth = exportLayoutMode ? 1.1 : 0.75;
          ctx.stroke();

          ctx.fillStyle = 'rgba(255,255,255,0.44)';
          ctx.shadowBlur = 0;
          ctx.font = bracketFont;
          ctx.fillText('[', drawX + phrasePaddingX + openBracketAdvance / 2, stripY + chipHeight / 2);
          ctx.font = entryFont;
          drawX += phrasePaddingX + openBracketAdvance;
        }

        phrase.entries.forEach((entry, entryIndex) => {
          const active = entry.sequenceIndex === activeBaseSequenceIndex;
          const chipColor = entry.color;
          const chipWidth = measureEntryWidth(entry);
          drawRoundedRect(ctx, drawX, stripY, chipWidth, chipHeight, chipRadius);
          ctx.fillStyle = active
            ? `${chipColor}${exportLayoutMode ? '44' : '30'}`
            : `${chipColor}${exportLayoutMode ? '1B' : '12'}`;
          ctx.fill();
          ctx.strokeStyle = active ? `${chipColor}C8` : `${chipColor}30`;
          ctx.lineWidth = active ? (exportLayoutMode ? 2.25 : 1.35) : (exportLayoutMode ? 1.1 : 0.85);
          ctx.stroke();
          ctx.fillStyle = active ? chipColor : `${chipColor}C0`;
          ctx.shadowBlur = active ? (exportLayoutMode ? 13 : 7) * glowMultiplier : 0;
          ctx.shadowColor = active ? `${chipColor}88` : 'transparent';
          ctx.fillText(getEntryText(entry), drawX + chipWidth / 2, stripY + chipHeight / 2);
          drawX += chipWidth + (entryIndex < phrase.entries.length - 1 ? chipGap : 0);
        });

        if (!singlePhrase) {
          ctx.fillStyle = 'rgba(255,255,255,0.44)';
          ctx.shadowBlur = 0;
          ctx.font = bracketFont;
          ctx.fillText(']', drawX + closeBracketAdvance / 2, stripY + chipHeight / 2);
          ctx.font = entryFont;
          drawX += closeBracketAdvance;
        }

        if (showPhraseRepeatCounts && phrase.repeatCount > 1) {
          const repeatText = `${phrase.repeatCount}x`;
          const repeatWidth = ctx.measureText(repeatText).width + repeatPaddingX;
          drawX += repeatGap;
          ctx.fillStyle = singlePhrase ? 'rgba(255,255,255,0.58)' : 'rgba(255,255,255,0.72)';
          ctx.shadowBlur = 0;
          ctx.fillText(repeatText, drawX + repeatWidth / 2, stripY + chipHeight / 2);
          drawX += repeatWidth;
        }
      });

      if (hiddenPhraseCount > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.shadowBlur = 0;
        ctx.fillText('...', drawX + (exportLayoutMode ? 18 : 10), stripY + chipHeight / 2);
      }
      ctx.restore();
    }

    if (currentStudy.pulseLayerVisible && currentStudy.pulseLayerEnabled && !currentStudy.modulation) {
      const pulseStepCount = Math.max(1, stepsPerBar);
      const pulseRadius = metrics.outerRadius;
      ctx.save();
      ctx.beginPath();
      ctx.arc(metrics.circleCenterX, metrics.circleCenterY, pulseRadius, 0, TAU);
      ctx.strokeStyle = 'rgba(127, 215, 255, 0.28)';
      ctx.lineWidth = (exportLayoutMode ? 1.9 : 1.25) * shellScale;
      ctx.stroke();

      for (let index = 0; index < pulseStepCount; index += 1) {
        if (isReferenceBeatStart(currentStudy, index)) {
          continue;
        }
        const point = getPulseLayerPoint(
          metrics.circleCenterX, metrics.circleCenterY, pulseRadius, index, pulseStepCount,
        );
        drawRiffSubdivision(point, index, pointScale);
      }
      ctx.restore();
    }

    if (currentStudy.showBarProgressRing && !currentStudy.morph && !currentStudy.modulation && currentStudy.viewMode !== 'unwrapped') {
      const ring=riffBarRingProgress(currentStudy,referenceProgress);
      const radius=Math.min(metrics.outerRadius+9,rect.width/2-6,metrics.circleCenterY-6,rect.height-metrics.circleCenterY-6);
      const gap=Math.min(0.025,TAU/ring.bars*0.1);
      const color=currentStudy.riff.color;
      ctx.save();
      ctx.lineCap='round';
      ring.segments.forEach((segment,index)=>{
        const start=segment.start*TAU-Math.PI/2+gap;
        const end=segment.end*TAU-Math.PI/2-gap;
        ctx.beginPath();ctx.arc(metrics.circleCenterX,metrics.circleCenterY,radius,start,end);
        ctx.lineWidth=3;ctx.strokeStyle=currentStudy.playing && index===ring.bar?`${color}65`:'rgba(191,219,239,0.16)';ctx.stroke();
        if(ring.bars<=16) {
          const angle=(start+end)/2;
          ctx.font='9px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.fillStyle=currentStudy.playing && index===ring.bar?color:'rgba(191,219,239,0.5)';
          ctx.fillText(String(index+1),metrics.circleCenterX+Math.cos(angle)*(radius+13),metrics.circleCenterY+Math.sin(angle)*(radius+13));
        }
      });
      if (currentStudy.playing) {
      const active=ring.segments[ring.bar];
      const start=active.start*TAU-Math.PI/2+gap;
      const head=Math.max(start,Math.min(active.end*TAU-Math.PI/2-gap,ring.phase/ring.bars*TAU-Math.PI/2));
      ctx.beginPath();ctx.arc(metrics.circleCenterX,metrics.circleCenterY,radius,start,head);
      ctx.strokeStyle=color;ctx.lineWidth=4;ctx.shadowColor=color;ctx.shadowBlur=10*glowMultiplier;ctx.stroke();
      ctx.beginPath();ctx.arc(metrics.circleCenterX+Math.cos(head)*radius,metrics.circleCenterY+Math.sin(head)*radius,3,0,TAU);ctx.fillStyle=color;ctx.fill();
      }
      ctx.restore();
    }

    if (currentStudy.showReferenceRing && !currentStudy.modulation) {
      ctx.save();
      ctx.beginPath();
      metrics.referenceVertices.forEach((vertex, index) => {
        if (index === 0) {
          ctx.moveTo(vertex.x, vertex.y);
        } else {
          ctx.lineTo(vertex.x, vertex.y);
        }
      });
      ctx.closePath();
      ctx.strokeStyle = flashActive
        ? 'rgba(255,209,102,0.56)'
        : `rgba(255,255,255,${0.16 * lineAlpha})`;
      ctx.lineWidth = (flashActive ? 2.3 : 1.45) * shellScale;
      if (flashActive || currentStudy.emphasisMode === 'groove') {
        ctx.fillStyle = flashActive ? 'rgba(255,209,102,0.055)' : 'rgba(255,255,255,0.022)';
        ctx.fill();
      }
      ctx.stroke();
      ctx.restore();

      metrics.referenceVertices.forEach((vertex, index) => {
        const meterCount = metrics.referenceVertices.length;
        const labelDensityFade = Math.max(0, Math.min(1, (meterCount - 12) / 40));
        const labelAlpha = currentDisplaySettings.showMeterNumbers === false
          ? 0
          : Math.max(0.48, 0.86 - labelDensityFade * 0.2);
        const labelScale = Math.max(0.74, 1 - Math.max(0, meterCount - 32) * 0.012);
        const isBackbeatVertex =
          activeBackbeatStepPositions.includes(index * stepsPerBeat + 1);
        const beatFlashStrength =
          referenceBeatFlashBeatRef.current === index
            ? Math.max(0, (referenceBeatFlashUntilRef.current - now) / REFERENCE_BEAT_FLASH_DURATION)
            : 0;
        const vertexRadius =
          ((index === 0 ? 6.2 : isBackbeatVertex ? 5.8 : 5.1) +
            beatFlashStrength * (isBackbeatVertex ? 3.4 : 3)) *
          shellScale;

        ctx.save();
        ctx.strokeStyle =
          isBackbeatVertex
            ? 'rgba(255,136,194,0.24)'
            : 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 1 * shellScale;
        ctx.beginPath();
        ctx.moveTo(metrics.circleCenterX, metrics.circleCenterY);
        ctx.lineTo(vertex.x, vertex.y);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.fillStyle = isBackbeatVertex
          ? 'rgba(255,136,194,0.9)'
          : index === 0
            ? 'rgba(255,255,255,0.9)'
            : 'rgba(255,255,255,0.52)';
        ctx.shadowBlur = (8 + beatFlashStrength * 18) * glowMultiplier * shellScale;
        ctx.shadowColor = isBackbeatVertex
          ? 'rgba(255,136,194,0.48)'
          : 'rgba(255,255,255,0.24)';
        ctx.beginPath();
        ctx.arc(vertex.x, vertex.y, vertexRadius, 0, TAU);
        ctx.fill();
        ctx.restore();

        if (beatFlashStrength > 0) {
          ctx.save();
          ctx.strokeStyle = isBackbeatVertex ? 'rgba(255,136,194,0.86)' : 'rgba(255,255,255,0.72)';
          ctx.lineWidth = (isBackbeatVertex ? 2.25 : 1.55) * shellScale;
          ctx.globalAlpha = Math.min(1, beatFlashStrength + 0.15);
          ctx.shadowBlur = (9 + beatFlashStrength * 18) * glowMultiplier * shellScale;
          ctx.shadowColor = isBackbeatVertex ? 'rgba(255,136,194,0.6)' : 'rgba(255,255,255,0.42)';
          ctx.beginPath();
          ctx.arc(vertex.x, vertex.y, vertexRadius + (6 + beatFlashStrength * 4) * shellScale, 0, TAU);
          ctx.stroke();
          ctx.restore();
        }

        if (labelAlpha > 0) {
          ctx.save();
          ctx.globalAlpha = labelAlpha * (subtleLiveLabels ? 0.92 : 1);
          ctx.font = `${Math.max(subtleLiveLabels ? 6.5 : 7.2, (subtleLiveLabels ? 9.9 : 11) * labelScale * shellScale * exportLabelScale)}px "SF Mono", "Fira Code", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const labelY = vertex.y - (17 + Math.max(0, 1 - labelScale) * 7) * shellScale * exportLabelScale;
          ctx.lineWidth = 2.4 * shellScale;
          ctx.strokeStyle = 'rgba(5,6,10,0.74)';
          ctx.strokeText(`${index + 1}`, vertex.x, labelY);
          ctx.fillStyle =
            isBackbeatVertex
              ? 'rgba(255,136,194,0.96)'
              : index === 0
                ? 'rgba(255,255,255,0.96)'
                : 'rgba(255,255,255,0.84)';
          ctx.fillText(`${index + 1}`, vertex.x, labelY);
          ctx.restore();
        }
      });

      if (meterSubdivisionMarksVisible) {
        metrics.referencePerimeterPoints.forEach((point, index) => {
          const isBeat = isReferenceBeatStart(currentStudy, index);
          if (isBeat) {
            return;
          }
          const subdivisionFlashStrength =
            getSubdivisionImpactStrength(index);
          const vectorX = point.x - metrics.circleCenterX;
          const vectorY = point.y - metrics.circleCenterY;
          const vectorLength = Math.max(1, Math.hypot(vectorX, vectorY));
          const unitX = vectorX / vectorLength;
          const unitY = vectorY / vectorLength;
          const tickLength = (11 + subdivisionFlashStrength * 5) * shellScale;
          const innerX = point.x - unitX * tickLength;
          const innerY = point.y - unitY * tickLength;
          const outerX = point.x + unitX * (3.5 * shellScale);
          const outerY = point.y + unitY * (3.5 * shellScale);

          ctx.save();
          ctx.strokeStyle = `rgba(127,215,255,${0.18 + subdivisionFlashStrength * 0.24})`;
          ctx.lineWidth = (1.05 + subdivisionFlashStrength * 0.65) * shellScale;
          ctx.shadowBlur = (2 + subdivisionFlashStrength * 9) * glowMultiplier * shellScale;
          ctx.shadowColor = 'rgba(127,215,255,0.34)';
          ctx.beginPath();
          ctx.moveTo(innerX, innerY);
          ctx.lineTo(outerX, outerY);
          ctx.stroke();
          ctx.restore();

          if (subdivisionSpokesVisible) {
            ctx.save();
            ctx.strokeStyle = `rgba(127,215,255,${0.055 + subdivisionFlashStrength * 0.06})`;
            ctx.lineWidth = 0.75 * shellScale;
            ctx.beginPath();
            ctx.moveTo(metrics.circleCenterX, metrics.circleCenterY);
            ctx.lineTo(
              metrics.circleCenterX + unitX * (metrics.outerRadius - 18 * shellScale),
              metrics.circleCenterY + unitY * (metrics.outerRadius - 18 * shellScale),
            );
            ctx.stroke();
            ctx.restore();
          }
        });
      }

      metrics.referencePerimeterPoints.forEach((point, index) => {
        const isDownbeat = renderStudy.reference.showDownbeats && index === 0;
        const isBeat = isReferenceBeatStart(renderStudy, index);
        const isBackbeat = activeBackbeatStepPositions.includes(index + 1);
        if (denseReferenceMeter && !isBeat && !isDownbeat && !isBackbeat) {
          return;
        }
        if (currentStudy.pulseLayerVisible && currentStudy.pulseLayerEnabled && !isBeat && !isDownbeat && !isBackbeat) {
          return;
        }
        const beatFlashStrength =
          referenceBeatFlashStepRef.current === index
            ? Math.max(0, (referenceBeatFlashUntilRef.current - now) / REFERENCE_BEAT_FLASH_DURATION)
            : 0;
        const pointRadius =
          ((isDownbeat ? 5.8 : isBackbeat ? 5.1 : isBeat ? 4.2 : 2.4) +
            beatFlashStrength * (isBackbeat ? 3.4 : isBeat ? 3 : 2.2)) *
          shellScale;

        ctx.save();
        ctx.fillStyle = isBackbeat
          ? 'rgba(255,136,194,0.9)'
          : isDownbeat
            ? 'rgba(255,255,255,0.88)'
            : isBeat
              ? 'rgba(255,255,255,0.56)'
              : meterSubdivisionMarksVisible
                ? 'rgba(127,215,255,0.34)'
                : 'rgba(255,255,255,0.16)';
        ctx.shadowBlur = (isBeat ? 6 + beatFlashStrength * 18 : 0) * glowMultiplier * shellScale;
        ctx.shadowColor = isBackbeat
          ? 'rgba(255,136,194,0.42)'
          : 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(point.x, point.y, pointRadius, 0, TAU);
        ctx.fill();
        ctx.restore();

        if (beatFlashStrength > 0) {
          ctx.save();
          ctx.strokeStyle = isBackbeat ? 'rgba(255,136,194,0.86)' : 'rgba(255,255,255,0.72)';
          ctx.lineWidth = (isBackbeat ? 2.25 : 1.55) * shellScale;
          ctx.globalAlpha = Math.min(1, beatFlashStrength + 0.15);
          ctx.shadowBlur = (9 + beatFlashStrength * 18) * glowMultiplier * shellScale;
          ctx.shadowColor = isBackbeat ? 'rgba(255,136,194,0.6)' : 'rgba(255,255,255,0.42)';
          ctx.beginPath();
          ctx.arc(point.x, point.y, pointRadius + (6 + beatFlashStrength * 4) * shellScale, 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
      });

      if (currentStudy.pulseLayerVisible && !currentStudy.pulseLayerEnabled && !denseReferenceMeter) {
        metrics.referencePerimeterPoints.forEach((point, index) => {
          if (isReferenceBeatStart(currentStudy, index)) {
            return;
          }
          drawRiffSubdivision(point, index, shellScale);
        });
      }

      if (outerReferenceHitHighlights.length > 0) {
        outerReferenceHitHighlights.forEach((entry) => {
          const hitPulseStrength = entry.current
            ? Math.max(0, 1 - Math.abs((referenceProgress % 1) - 0.22) / 0.78)
            : 0;
          const hitRadius =
            ((entry.accented ? 3.7 : 3) + hitPulseStrength * (entry.accented ? 1.5 : 1.1)) *
            shellScale;

          ctx.save();
          ctx.globalAlpha = entry.current ? 0.42 : entry.accented ? 0.3 : 0.22;
          ctx.fillStyle = activeRiffColor;
          ctx.shadowBlur =
            (entry.current ? 5 + hitPulseStrength * 5 : entry.accented ? 4 : 2.5) *
            glowMultiplier *
            shellScale;
          ctx.shadowColor = `${activeRiffColor}${entry.current ? '55' : entry.accented ? '42' : '30'}`;
          ctx.beginPath();
          ctx.arc(entry.point.x, entry.point.y, hitRadius, 0, TAU);
          ctx.fill();
          ctx.restore();

          ctx.save();
          ctx.globalAlpha = entry.current ? 0.34 : 0.22;
          ctx.strokeStyle = entry.accented ? 'rgba(255,255,255,0.38)' : `${activeRiffColor}66`;
          ctx.lineWidth = (entry.current ? 0.9 : 0.7) * shellScale;
          ctx.beginPath();
          ctx.arc(
            entry.point.x,
            entry.point.y,
            hitRadius + (entry.current ? 3.6 : 2.6) * shellScale,
            0,
            TAU,
          );
          ctx.stroke();
          ctx.restore();

          if (entry.accented) {
            ctx.save();
            ctx.globalAlpha = entry.current ? 0.46 : 0.3;
            ctx.fillStyle = 'rgba(255,255,255,0.58)';
            ctx.strokeStyle = 'rgba(17,17,22,0.36)';
            ctx.lineWidth = 0.65 * shellScale;
            drawDiamondMarker(ctx, entry.point.x, entry.point.y, 2 * shellScale);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        });
      }

      if (flashActive) {
        const highlightIndices = [
          metrics.referencePerimeterPoints.length - 2,
          metrics.referencePerimeterPoints.length - 1,
          0,
          1,
          2,
        ].filter(
          (value, index, array) =>
            value >= 0 && value < metrics.referencePerimeterPoints.length && array.indexOf(value) === index,
        );
        ctx.save();
        ctx.strokeStyle = 'rgba(255,209,102,0.82)';
        ctx.lineWidth = 3.2;
        ctx.shadowBlur = 14 * glowMultiplier;
        ctx.shadowColor = 'rgba(255,209,102,0.52)';
        ctx.beginPath();
        highlightIndices.forEach((pointIndex, index) => {
          const point = metrics.referencePerimeterPoints[pointIndex];
          if (index === 0) {
            ctx.moveTo(point.x, point.y);
          } else {
            ctx.lineTo(point.x, point.y);
          }
        });
        ctx.stroke();
        ctx.restore();
      }
    }

    if (innerClockVisible && currentStudy.showPhraseRing) {
      ctx.save();
      ctx.strokeStyle = flashActive
        ? `${activeRiffColor}66`
        : `${activeRiffColor}${Math.round(0x22 * lineAlpha).toString(16).padStart(2, '0')}`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(metrics.circleCenterX, metrics.circleCenterY, metrics.innerRadius, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    if (innerClockVisible && currentStudy.morph) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(metrics.circleCenterX, metrics.circleCenterY, metrics.innerRadius, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    if (innerClockVisible && currentStudy.showPhraseRing && activeRiffPoints.length >= 2) {
      const twoPointShape = !carveViewActive && activeRiffPoints.length === 2
        ? getTwoPointRiffShape(activeRiffPoints[0], activeRiffPoints[1],
          { x: metrics.circleCenterX, y: metrics.circleCenterY }, metrics.innerRadius)
        : null;
      if (twoPointShape) {
        const [a, left, b, right] = twoPointShape;
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(left.x, left.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(right.x, right.y);
        ctx.closePath();
        if (currentStudy.showPhraseFill) {
          ctx.fillStyle = activeRiffColor;
          ctx.globalAlpha = 0.14;
          ctx.fill();
        }
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = activeRiffColor;
        ctx.lineWidth = 2.1;
        ctx.shadowBlur = 14 * glowMultiplier;
        ctx.shadowColor = activeRiffColor;
        ctx.stroke();
        ctx.restore();
      } else {
        if (!carveViewActive && currentStudy.showPhraseFill) {
          ctx.save();
          ctx.fillStyle = activeRiffColor;
          ctx.globalAlpha = 0.14;
          ctx.beginPath();
          ctx.moveTo(activeRiffPoints[0].x, activeRiffPoints[0].y);
          for (let index = 1; index < activeRiffPoints.length; index += 1) {
            ctx.lineTo(activeRiffPoints[index].x, activeRiffPoints[index].y);
          }
          if (activeRiffPoints.length >= 3) {
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }

        if (!carveViewActive) {
          ctx.save();
          ctx.strokeStyle = activeRiffColor;
          ctx.lineWidth = 2.1;
          ctx.globalAlpha = 0.9;
          ctx.shadowBlur = 14 * glowMultiplier;
          ctx.shadowColor = activeRiffColor;
          ctx.beginPath();
          ctx.moveTo(activeRiffPoints[0].x, activeRiffPoints[0].y);
          for (let index = 1; index < activeRiffPoints.length; index += 1) {
            ctx.lineTo(activeRiffPoints[index].x, activeRiffPoints[index].y);
          }
          if (activeRiffPoints.length >= 3) {
            ctx.closePath();
          }
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    if (innerClockVisible && currentStudy.showPhraseRing && carveViewActive) {
      drawRhythmContour(ctx, riffPoints, {
        centerX: metrics.circleCenterX,
        centerY: metrics.circleCenterY,
        radius: metrics.innerRadius,
        stepCount: visibleRiff.stepCount,
        color: activeRiffColor,
        glowMultiplier,
        pointScale,
        showLabels: false,
        intensity: contourIntensity,
        fill: currentStudy.showPhraseFill,
      });
    }

    if (innerClockVisible && circularPhraseBoundsActive && activeRiffPoints.length >= 2) {
      const activePoints = [...activeRiffPoints].sort((a, b) => a.index - b.index);
      const groupRadius = metrics.innerRadius;
      const labelRingRadius =
        groupRadius +
        (visibleRiff.stepCount > 24 ? 19 : 16) * pointScale +
        (exportLayoutMode ? 3 * pointScale : 0);
      const labelCandidates: Array<{
        x: number;
        y: number;
        label: string;
        span: number;
      }> = [];

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      activePoints.forEach((point, index) => {
        const nextPoint = activePoints[(index + 1) % activePoints.length];
        const stepSpan =
          nextPoint.index > point.index
            ? nextPoint.index - point.index
            : visibleRiff.stepCount - point.index + nextPoint.index;
        // Adjacent hits already connect through the riff shape. Only add a
        // grouping bridge when it spans at least one inactive step.
        if (stepSpan <= 1) {
          return;
        }

        const startAngle = point.angle;
        const endAngle =
          nextPoint.index > point.index ? nextPoint.angle : nextPoint.angle + TAU;
        const arcSpan = endAngle - startAngle;
        if (arcSpan <= 0.035) {
          return;
        }

        const groupingArc = getRiffGroupingArc(startAngle, endAngle);
        if (!groupingArc) return;
        const [arcStart, arcEnd] = groupingArc;
        const midAngle = startAngle + arcSpan / 2;
        const labelX = metrics.circleCenterX + Math.cos(midAngle) * labelRingRadius;
        const labelY = metrics.circleCenterY + Math.sin(midAngle) * labelRingRadius;

        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = activeRiffColor;
        ctx.lineWidth = 1.45 * pointScale;
        ctx.shadowBlur = 10 * glowMultiplier * pointScale;
        ctx.shadowColor = `${activeRiffColor}88`;
        ctx.beginPath();
        ctx.arc(metrics.circleCenterX, metrics.circleCenterY, groupRadius, arcStart, arcEnd);
        ctx.stroke();
        ctx.restore();

        labelCandidates.push({
          x: labelX,
          y: labelY,
          label: String(stepSpan),
          span: stepSpan,
        });
      });

      const placedLabels: Array<{ x: number; y: number; radius: number }> = [];
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.max(subtleLiveLabels ? 7.2 : 8, (subtleLiveLabels ? 9 : 10) * pointScale * nodeLabelScale)}px "SF Mono", "Fira Code", monospace`;
      labelCandidates
        .sort((a, b) => b.span - a.span)
        .forEach((candidate) => {
          const textWidth = ctx.measureText(candidate.label).width;
          const candidateRadius = Math.max(8 * pointScale, textWidth / 2 + 4 * pointScale);
          const collides = placedLabels.some(
            (placed) =>
              Math.hypot(candidate.x - placed.x, candidate.y - placed.y) <
              candidateRadius + placed.radius + 2.5 * pointScale,
          );
          if (collides) {
            return;
          }
          placedLabels.push({ x: candidate.x, y: candidate.y, radius: candidateRadius });

          ctx.save();
          ctx.lineWidth = 4 * pointScale;
          ctx.strokeStyle = 'rgba(8,9,13,0.88)';
          ctx.shadowBlur = 7 * glowMultiplier * pointScale;
          ctx.shadowColor = 'rgba(0,0,0,0.82)';
          ctx.strokeText(candidate.label, candidate.x, candidate.y);
          ctx.fillStyle = activeRiffColor;
          ctx.globalAlpha = subtleLiveLabels ? 0.83 : 0.9;
          ctx.shadowBlur = 6 * glowMultiplier * pointScale;
          ctx.shadowColor = `${activeRiffColor}AA`;
          ctx.fillText(candidate.label, candidate.x, candidate.y);
          ctx.restore();
        });
      ctx.restore();

      ctx.restore();
    }

    if (innerClockVisible) {
    // Use the same fractional hit times as playback, including unequal Morph groups.
    const morphReleases = new Map<number, number>();
    if (currentStudy.morph && currentStudy.playing && !showingPickup) {
      const rate = getReferenceStepsPerSecond({
        ...currentStudy.morph.reference, bpm: currentStudy.reference.bpm, clockScale: currentStudy.reference.clockScale,
      });
      const from = riffReferenceProgress - rate * REFERENCE_BEAT_FLASH_DURATION / 1000;
      for (const hit of transformedRiffEvents(currentStudy, from, riffReferenceProgress)) {
        if (!hit.accented) morphReleases.set(hit.index, getImpactRemaining(
          (riffReferenceProgress - hit.time) * 1000 / rate, REFERENCE_BEAT_FLASH_DURATION,
        ));
      }
    }
    riffPoints.forEach((point) => {
      const overlayState = currentStudy.overlay?.steps?.[point.index] ?? 'inherit';
      const overlaySoundAndImpact = Boolean(
        currentStudy.overlay?.soundAndImpact?.[point.index],
      );
      const overlayEngaged =
        Boolean(currentStudy.overlay?.enabled) &&
        (Boolean(currentStudy.overlay?.immediateSteps?.[point.index]) ||
          (!currentStudy.riffSequenceEnabled &&
            currentAbsoluteReferenceStep >= Math.max(1, currentStudy.riff.stepCount)));
      const editingOverlay = overlayEditModeRef.current && !currentStudy.riffSequenceEnabled;
      const isSelected = selectedStepRef.current === point.index;
      const isHovered = !isSelected && currentHoveredStep === point.index;
      const isCurrent = innerClockMotionVisible && currentRiffStep === point.index;
      const isPhraseRestart = point.index === 0;
      const landingPointOverride = landingPointOverrides.get(point.index);
      const baseEffectiveActive = isCurrent
        ? currentRiffStepState.active
        : landingPointOverride?.active ?? point.active;
      const effectiveActive = editingOverlay
        ? overlayState === 'add' || (overlayState === 'inherit' && point.active)
        : overlayEngaged
          ? overlayState === 'add'
            ? overlaySoundAndImpact
            : overlayState === 'remove'
              ? point.active && overlaySoundAndImpact
              : baseEffectiveActive
          : baseEffectiveActive;
      const nodeHeadVisible = editingOverlay
        ? true
        : overlayEngaged
          ? overlayState !== 'remove' && (overlayState === 'add' || point.active)
          : true;
      const effectiveAccented = isCurrent
        ? currentRiffStepState.accented
        : landingPointOverride?.accented ?? point.accented;
      const attackRemaining = innerClockMotionVisible && !showingPickup
        ? Math.max(
            0,
            ((riffAttackUntilRef.current[point.index] ?? 0) - now) /
              riffAttackDuration(effectiveAccented),
          )
        : 0;
      if (currentStudy.morph && !point.accented) {
        ctx.save();
        const emphasis = isSelected || isHovered;
        ctx.fillStyle = point.active ? 'rgba(210,220,235,0.65)' : 'rgba(210,220,235,0.2)';
        ctx.beginPath();
        ctx.arc(point.x, point.y, (emphasis ? 4.5 : 3.2) * nodeScale, 0, TAU);
        ctx.fill();
        drawSubdivisionImpact(ctx, point.x, point.y, morphReleases.get(point.index) ?? 0,
          activeRiffColor, glowMultiplier, nodeScale);
        if (emphasis) {
          ctx.strokeStyle = activeRiffColor;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(point.x, point.y, 7 * nodeScale, 0, TAU); ctx.stroke();
        }
        ctx.restore();
        return;
      }
      const classicContourNodes = carveViewActive && visibleRiff.stepCount <= 60;
      const radius =
        ((isSelected
          ? 8.4
          : isHovered
            ? effectiveActive
              ? 7
              : 5.4
            : effectiveActive
              ? classicContourNodes
                ? effectiveAccented || isPhraseRestart ? 5.75 : 4.35
                : circularPhraseBoundsActive
                  ? 6.15
                  : 5.65
              : carveViewActive
                ? 3.8
                : circularPhraseBoundsActive
                  ? 3.8
                  : 3.35) +
          attackRemaining * (effectiveAccented ? 3 : 1.8)) *
        nodeHeadScale;

      if (isHovered) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1.65 * nodeScale;
        ctx.shadowBlur = 15 * glowMultiplier * nodeScale;
        ctx.shadowColor = activeRiffColor;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius + 5.6 * nodeScale, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = activeRiffColor;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius + 8.5 * nodeScale, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      if (isSelected) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.88)';
        ctx.lineWidth = 1.45 * nodeScale;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius + 4.5 * nodeScale, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      if (nodeHeadVisible) {
      ctx.save();
      ctx.fillStyle = overlayState === 'add' && (editingOverlay || overlayEngaged)
        ? '#9C8CFF'
        : effectiveActive
          ? activeRiffColor
        : carveViewActive
          ? 'rgba(255,255,255,0.38)'
        : circularPhraseBoundsActive
          ? 'rgba(255,255,255,0.38)'
          : 'rgba(255,255,255,0.24)';
      ctx.globalAlpha = effectiveActive
        ? classicContourNodes
          ? Math.min(0.95, (isHovered ? 0.95 : 0.74) + attackRemaining * 0.24)
          : Math.min(1, (isHovered ? 1 : 0.88) + attackRemaining * 0.3)
        : carveViewActive
          ? (isHovered ? 0.62 : 0.48) * inactiveAlpha
        : circularPhraseBoundsActive
          ? isHovered
            ? 0.62
            : 0.48
          : (isHovered ? 0.52 : 0.34) * inactiveAlpha;
      // Each hit owns its fade; moving to the next step must not switch this glow off.
      ctx.shadowBlur = effectiveActive
        ? classicContourNodes
          ? ((isHovered ? 12 : 5.5) + attackRemaining * 14) * glowMultiplier * nodeScale
          : ((isHovered ? 16 : 9) + attackRemaining * 18) * glowMultiplier * nodeScale
        : isHovered
          ? 10 * glowMultiplier * nodeScale
          : carveViewActive
            ? 3 * glowMultiplier * nodeScale
          : circularPhraseBoundsActive
            ? 3 * glowMultiplier * nodeScale
            : 1.4 * glowMultiplier * nodeScale;
      ctx.shadowBlur *= 1 - 0.45 * denseReadability;
      ctx.shadowColor = overlayState === 'add' && (editingOverlay || overlayEngaged)
        ? 'rgba(156,140,255,0.9)'
        : effectiveActive || isHovered
          ? activeRiffColor
          : circularPhraseBoundsActive
            ? 'rgba(255,255,255,0.16)'
            : 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, TAU);
      ctx.fill();
      if (denseReadability > 0 && effectiveActive) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = `rgba(8,12,16,${0.35 * denseReadability})`;
        ctx.lineWidth = 0.85 * pointScale;
        ctx.stroke();
      }
      ctx.restore();
      }

      if (editingOverlay && overlayState !== 'inherit') {
        ctx.save();
        ctx.strokeStyle = '#9C8CFF';
        ctx.lineWidth = 1.8 * nodeScale;
        ctx.globalAlpha = overlayState === 'remove' ? 0.9 : 0.72;
        ctx.setLineDash(overlayState === 'remove' ? [3 * nodeScale, 2 * nodeScale] : []);
        ctx.shadowBlur = 9 * glowMultiplier * nodeScale;
        ctx.shadowColor = 'rgba(156,140,255,0.72)';
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius + 3.4 * nodeScale, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      if (nodeHeadVisible && circularPhraseBoundsActive && !effectiveActive) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.24)';
        ctx.lineWidth = 0.9 * nodeScale;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius + 1.2 * nodeScale, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      if (attackRemaining > 0 && effectiveActive) {
        ctx.save();
        ctx.strokeStyle = effectiveAccented
          ? 'rgba(255,209,102,0.95)'
          : `${activeRiffColor}CC`;
        ctx.lineWidth = (effectiveAccented ? 2.25 : 1.55) * nodeScale;
        ctx.globalAlpha = Math.min(1, attackRemaining + 0.15);
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius + 6 * nodeScale + attackRemaining * 4 * nodeScale, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      if (nodeHeadVisible && (effectiveAccented || isPhraseRestart)) {
        ctx.save();
        ctx.strokeStyle = effectiveAccented
          ? 'rgba(255,209,102,0.88)'
          : 'rgba(255,255,255,0.46)';
        ctx.lineWidth = (effectiveAccented ? 1.9 : 1.2) * nodeScale;
        ctx.beginPath();
        ctx.arc(
          point.x,
          point.y,
          radius + (effectiveAccented ? 3.6 : 2.8) * nodeScale,
          0,
          TAU,
        );
        ctx.stroke();
        ctx.restore();
      }

      if (effectiveAccented && effectiveActive) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,209,102,0.96)';
        ctx.strokeStyle = 'rgba(17,17,22,0.72)';
        ctx.lineWidth = nodeScale;
        drawDiamondMarker(
          ctx,
          point.x,
          point.y,
          Math.max(2.8 * nodeScale, radius * 0.42),
        );
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (isPhraseRestart && !subtleLiveLabels) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        drawTriangleMarker(
          ctx,
          point.x,
          point.y - (isSelected ? 14 : 12),
          isSelected ? 4.2 : 3.5,
        );
        ctx.fill();
        ctx.restore();
      }

      const selectedDistance = selectedStepRef.current == null ? Infinity : Math.min(
        Math.abs(point.index - selectedStepRef.current),
        visibleRiff.stepCount - Math.abs(point.index - selectedStepRef.current),
      );
      const showDenseLabel = labelStride === 1 || isSelected ||
        ((point.index === 0 || (point.index + 1) % labelStride === 0) && selectedDistance > 1);
      if (currentStudy.showStepLabels && showDenseLabel && (!circularPhraseBoundsActive || carveViewActive)) {
        const stepLabel = !currentStudy.morph && currentStudy.showCountLabels
          ? formatSubdivisionCountLabel(point.index, getReferenceStepsPerBeat(renderStudy.reference))
          : String(point.index + 1);
        const densityLabelScale = visibleRiff.stepCount > 60
          ? nodeLabelScale
          : visibleRiff.stepCount > 56
            ? 0.62
            : visibleRiff.stepCount > 40
              ? 0.68
              : 0.76;
        const labelScale = densityLabelScale * exportLabelScale;
        // Keep the original default placement independently of the label's typography.
        const positionDensity = visibleRiff.stepCount > 60
          ? nodeLabelScale
          : visibleRiff.stepCount > 28 ? 0.76 : visibleRiff.stepCount > 20 ? 0.86 : 1;
        const labelRadius = metrics.innerRadius + 18 +
          (1 - Math.min(1, positionDensity)) * 10 + (exportLayoutMode ? 8 : 0);
        if (denseReadability > 0 && (point.index === 0 || (point.index + 1) % 5 === 0)) {
          const tickStart = metrics.innerRadius + Math.max(radius + 2 * nodeScale, 6 * pointScale);
          const tickEnd = Math.min(tickStart + 4 * pointScale, labelRadius - 5 * pointScale);
          if (tickEnd > tickStart) {
            ctx.save();
            ctx.strokeStyle = `rgba(255,255,255,${(effectiveActive ? 0.38 : 0.2) * denseReadability})`;
            ctx.lineWidth = 0.8 * pointScale;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(metrics.circleCenterX + Math.cos(point.angle) * tickStart,
              metrics.circleCenterY + Math.sin(point.angle) * tickStart);
            ctx.lineTo(metrics.circleCenterX + Math.cos(point.angle) * tickEnd,
              metrics.circleCenterY + Math.sin(point.angle) * tickEnd);
            ctx.stroke();
            ctx.restore();
          }
        }
        ctx.save();
        ctx.fillStyle = isSelected
          ? 'rgba(255,255,255,0.92)'
          : effectiveActive
            ? 'rgba(255,255,255,0.62)'
            : 'rgba(255,255,255,0.38)';
        ctx.globalAlpha = subtleLiveLabels ? 0.92 : 1;
        ctx.font = `${Math.max(subtleLiveLabels ? 6.8 : 7.5, (subtleLiveLabels ? 9 : 10) * labelScale)}px "SF Mono", "Fira Code", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          stepLabel,
          metrics.circleCenterX + Math.cos(point.angle) * labelRadius,
          metrics.circleCenterY + Math.sin(point.angle) * labelRadius,
        );
        ctx.restore();
      }
    });

    }

    if (innerClockVisible) {
    landingReferenceStates.forEach((state) => {
      const markerRadius = state.accented ? 5.1 : 4.1;
      const markerX = state.point.x;
      const markerY = state.point.y;
      const markerColor = state.overridden ? '#7FD7FF' : 'rgba(127,215,255,0.72)';

      ctx.save();
      ctx.fillStyle = markerColor;
      ctx.globalAlpha = state.overridden ? 0.96 : 0.78;
      ctx.shadowBlur = (state.overridden ? 14 : 9) * glowMultiplier;
      ctx.shadowColor = `${markerColor}${state.overridden ? '55' : '38'}`;
      ctx.beginPath();
      ctx.arc(markerX, markerY, markerRadius, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(markerX, markerY, markerRadius + 2.4, 0, TAU);
      ctx.stroke();
      ctx.restore();

      if (state.accented) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.94)';
        ctx.strokeStyle = 'rgba(17,17,22,0.72)';
        ctx.lineWidth = 1;
        drawDiamondMarker(ctx, markerX, markerY, Math.max(2.2, markerRadius * 0.44));
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    });
    }

    if (
      innerClockVisible &&
      innerClockMotionVisible &&
      isFreeRestartMode &&
      currentStudy.landingEditEnabled &&
      currentRiffStepState.landingSlot != null &&
      currentRiffPoint
    ) {
      const landingPulseRemaining = Math.max(
        0,
        ((riffAttackUntilRef.current[currentRiffStep] ?? 0) - now) /
          (currentRiffStepState.accented ? 360 : 260),
      );
      const pulseStrength =
        landingPulseRemaining <= 0
          ? 0.45
          : landingPulseRemaining * landingPulseRemaining * (3 - 2 * landingPulseRemaining);
      const markerRadius = currentRiffStepState.accented ? 7.2 : 6.2;

      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.45 + pulseStrength * 0.55);
      ctx.fillStyle = '#7FD7FF';
      ctx.shadowBlur = (18 + pulseStrength * 22) * glowMultiplier;
      ctx.shadowColor = 'rgba(127,215,255,0.78)';
      ctx.beginPath();
      ctx.arc(currentRiffPoint.x, currentRiffPoint.y, markerRadius + pulseStrength * 3.2, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.5 + pulseStrength * 0.45);
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(currentRiffPoint.x, currentRiffPoint.y, markerRadius + 4 + pulseStrength * 8, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    if (innerClockVisible && selectedPoint && !isMobileRef.current) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.font = '10px "SF Mono", "Fira Code", monospace';
      ctx.textAlign = selectedPoint.x >= metrics.circleCenterX ? 'left' : 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `STEP ${selectedPoint.index + 1}`,
        selectedPoint.x + (selectedPoint.x >= metrics.circleCenterX ? 12 : -12),
        selectedPoint.y - 12,
      );
      ctx.restore();
    }

    if (!currentStudy.morph && !currentStudy.modulation && currentStudy.pulseLayerVisible) {
      if (currentStudy.playing) {
        const cursor = currentStudy.pulseLayerEnabled
          ? getPulseLayerPoint(metrics.circleCenterX, metrics.circleCenterY, metrics.outerRadius, stepWithinBar, stepsPerBar)
          : referenceCursorPoint;
        ctx.save();
        ctx.fillStyle = '#7FD7FF';
        ctx.beginPath();
        ctx.arc(cursor.x, cursor.y, 3 * pointScale, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    } else if (!currentStudy.morph && !currentStudy.modulation) {
      ctx.save();
      ctx.strokeStyle = flashActive ? 'rgba(255,209,102,0.88)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = flashActive ? 2.5 : 1.15;
      ctx.beginPath();
      ctx.moveTo(metrics.circleCenterX, metrics.circleCenterY);
      ctx.lineTo(referenceCursorPoint.x, referenceCursorPoint.y);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = flashActive ? 'rgba(255,209,102,0.95)' : 'rgba(255,255,255,0.88)';
      ctx.shadowBlur = (flashActive ? 14 : 8) * glowMultiplier;
      ctx.shadowColor = flashActive ? 'rgba(255,209,102,0.72)' : 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(referenceCursorPoint.x, referenceCursorPoint.y, flashActive ? 5.9 : 4.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    if (currentStudy.morph) {
      if (currentStudy.playing && !showingPickup) {
        ctx.save();
        ctx.fillStyle = activeRiffColor;
        ctx.beginPath();
        ctx.arc(phraseCursorPoint.x, phraseCursorPoint.y, 3 * nodeScale, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    } else if (innerClockMotionVisible) {
      const denseClock = visibleRiff.stepCount > 60;
      const clockDetailScale = denseClock ? nodeScale : 1;
      const clockHeadRadius = denseClock ? 6.8 * 0.85 * nodeHeadScale : 4.8;
      const clockHaloRadius = denseClock ? clockHeadRadius + 2 * nodeScale : 9.4;
      ctx.save();
      ctx.strokeStyle = `${activeRiffColor}68`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(metrics.circleCenterX, metrics.circleCenterY);
      ctx.lineTo(phraseCursorPoint.x, phraseCursorPoint.y);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = activeRiffColor;
      ctx.shadowBlur = 16 * glowMultiplier * clockDetailScale;
      ctx.shadowColor = activeRiffColor;
      ctx.beginPath();
      ctx.arc(phraseCursorPoint.x, phraseCursorPoint.y, clockHeadRadius, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.82)';
      ctx.lineWidth = 1.25 * clockDetailScale;
      ctx.beginPath();
      ctx.arc(phraseCursorPoint.x, phraseCursorPoint.y, clockHaloRadius, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Render voice icons last in the geometry stack so node heads and playback
    // cursors never cover the instrument marker.
    // Collect symbols at their actual canvas positions, including repeating voices.
    // Draw each cluster with width-aware spacing so exports cannot overlap larger cymbals.
    const voiceSymbols: Array<{
      event: RiffVoiceEvent; x: number; y: number; size: number;
      alpha: number; shadowBlur: number; shadowColor: string; ringRadius?: number;
    }> = [];
    const queueVoiceIcon = (x: number, y: number, size: number, event: RiffVoiceEvent, ringRadius?: number) => {
      voiceSymbols.push({ event, x, y, size, ringRadius, alpha: ctx.globalAlpha,
        shadowBlur: ctx.shadowBlur, shadowColor: ctx.shadowColor });
    };
    const voiceCellLabel =
      voiceEditModeRef.current && !currentStudy.playing
        ? selectedSequenceCellLabel
        : getRiffSequenceStateAtReferenceStep(currentStudy, currentAbsoluteReferenceStep)?.cell.label;
    const allVoiceEvents = getRiffVoiceEventsForCell(currentStudy, voiceCellLabel).filter(event => !currentStudy.lowGuitar || event.instrument !== 'guitar');
    // Export preroll shows the same fixed voice assignments as playback, so
    // instruments do not suddenly appear when recording leaves its first frame.
    const showAssignedVoices = currentStudy.playing || exportLayoutMode || exportRecordingMode || exportSnapshot;
    const voiceEvents = allVoiceEvents.filter((event) => showAssignedVoices
      ? getRiffVoiceRepeatInterval(event) == null
      : isRiffVoiceEventAtStep(currentStudy, event, 0));
    voiceEvents
      .filter((event) => event.surface === 'beat')
      .forEach((event) => {
        const vertex = getRiffVoiceRepeatInterval(event) != null && event.accentSurface === 'riff'
          ? riffPoints[0] : metrics.referenceVertices[event.index];
        if (!vertex) return;
        const offsetX = 0;
        const editing = voiceEditModeRef.current && selectedVoiceInstrument === event.instrument;
        const size = 19 * shellScale * (event.instrument === 'snare' ? 1.05 : 1);
        const nativeImpactRemaining =
          referenceBeatFlashBeatRef.current === event.index
            ? Math.max(0, (referenceBeatFlashUntilRef.current - now) / REFERENCE_BEAT_FLASH_DURATION)
            : 0;
        const voiceImpactRemaining = Math.max(
          0,
          ((voiceImpactUntilRef.current.get(getVoiceImpactKey(event)) ?? 0) - now) / 500,
        );
        const impactRemaining = Math.max(nativeImpactRemaining, voiceImpactRemaining);
        const impactIntensity = getVoiceImpactIntensity(impactRemaining);
        drawVoiceImpactBloom(
          ctx,
          vertex.x + offsetX,
          vertex.y,
          impactRemaining,
          shellScale,
          event.instrument === 'cymbal' ? 'rgba(255,209,102,0.96)' : 'rgba(127,215,255,0.92)',
        );
        ctx.save();
        ctx.shadowBlur = (6 + impactIntensity * 12 + (editing ? 4 : 0)) * glowMultiplier * shellScale;
        ctx.shadowColor = event.instrument === 'cymbal' ? 'rgba(255,209,102,0.66)' : 'rgba(127,215,255,0.58)';
        queueVoiceIcon(
          vertex.x + offsetX,
          vertex.y,
          size * (event.instrument === 'cymbal' ? 1.35 * (exportLayoutMode ? 1.5 : 1) : 1.22),
          event,
        );
        ctx.restore();
      });

    const subdivisionVoiceEvents = voiceEvents.filter(
      (event) => event.surface === 'subdivision',
    );
    subdivisionVoiceEvents.forEach((event) => {
      const point = riffPoints[event.index];
      if (!point) return;
      const offsetX = 0;
      const editing = voiceEditModeRef.current && selectedVoiceInstrument === event.instrument;
      const size = 21 * pointScale * (event.instrument === 'snare' ? 1.05 : 1);
      const nativeImpactRemaining = Math.max(
        0,
        ((riffAttackUntilRef.current[event.index] ?? 0) - now) / 320,
      );
      const voiceImpactRemaining = Math.max(
        0,
        ((voiceImpactUntilRef.current.get(getVoiceImpactKey(event)) ?? 0) - now) / 500,
      );
      const impactRemaining = Math.max(nativeImpactRemaining, voiceImpactRemaining);
      const impactIntensity = getVoiceImpactIntensity(impactRemaining);
      drawVoiceImpactBloom(
        ctx,
        point.x + offsetX,
        point.y,
        impactRemaining,
        pointScale,
        event.instrument === 'cymbal' ? 'rgba(255,209,102,0.96)' : `${activeRiffColor}E8`,
      );
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${size}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.shadowBlur = (5 + impactIntensity * 11 + (editing ? 4 : 0)) * glowMultiplier * pointScale;
      ctx.shadowColor = event.instrument === 'cymbal' ? 'rgba(255,209,102,0.66)' : `${activeRiffColor}92`;
      queueVoiceIcon(
        point.x + offsetX,
        point.y,
        size * (event.instrument === 'cymbal' ? 1.35 * (exportLayoutMode ? 1.5 : 1) : 1.22),
          event,
      );
      ctx.restore();
    });

    const getMeterVoicePoint = (stepIndex: number) => currentStudy.pulseLayerVisible && currentStudy.pulseLayerEnabled
      ? getPulseLayerPoint(
          metrics.circleCenterX,
          metrics.circleCenterY,
          metrics.outerRadius,
          stepIndex,
          stepsPerBar,
        )
      : metrics.referencePerimeterPoints[stepIndex];

    const referenceSubdivisionVoiceEvents = voiceEvents.filter(
      (event) => event.surface === 'reference-subdivision',
    );
    referenceSubdivisionVoiceEvents.forEach((event) => {
      const point = getMeterVoicePoint(event.index);
      if (!point) return;
      const offsetX = 0;
      const editing = voiceEditModeRef.current && selectedVoiceInstrument === event.instrument;
      const size = 18 * shellScale * (event.instrument === 'snare' ? 1.05 : 1);
      const voiceImpactRemaining = Math.max(
        0,
        ((voiceImpactUntilRef.current.get(getVoiceImpactKey(event)) ?? 0) - now) / 500,
      );
      const impactIntensity = getVoiceImpactIntensity(voiceImpactRemaining);
      drawVoiceImpactBloom(
        ctx,
        point.x + offsetX,
        point.y,
        voiceImpactRemaining,
        shellScale,
        event.instrument === 'cymbal' ? 'rgba(255,209,102,0.96)' : 'rgba(127,215,255,0.92)',
      );
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${size}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.shadowBlur = (5 + impactIntensity * 11 + (editing ? 4 : 0)) * glowMultiplier * shellScale;
      ctx.shadowColor = event.instrument === 'cymbal' ? 'rgba(255,209,102,0.66)' : 'rgba(127,215,255,0.58)';
      queueVoiceIcon(
        point.x + offsetX,
        point.y,
        size * (event.instrument === 'cymbal' ? 1.35 * (exportLayoutMode ? 1.5 : 1) : 1.22),
          event,
      );
      ctx.restore();
    });

    // Repeating voices move with the last hit and disappear between attacks.
    if (currentStudy.playing && !showingPickup) allVoiceEvents.forEach((event) => {
      const showOnRiff = event.accentSurface != null ? event.accentSurface === 'riff' : event.surface === 'subdivision';
      if (event.accentCycleFlash) {
        const completedAt = getLastRiffVoiceCycleCompletion(currentStudy, event, currentAbsoluteReferenceStep);
        if (completedAt != null) {
          const age = (riffReferenceProgress - completedAt) / getReferenceStepsPerSecond(currentStudy.morph ? { ...currentStudy.morph.reference, bpm: currentStudy.reference.bpm, clockScale: currentStudy.reference.clockScale } : currentStudy.reference);
          const fade = Math.max(0, 1 - age / 0.35);
          const completionIndex = showOnRiff
            ? getEffectiveRiffStepStateAtReferenceStep(currentStudy, completedAt).phraseIndex
            : completedAt % stepsPerBar;
          const completionPoint = showOnRiff ? riffPoints[completionIndex] : getMeterVoicePoint(completionIndex);
          if (fade > 0 && completionPoint) {
            ctx.save();
            ctx.globalAlpha = fade * 0.38;
            // Also show the cycle boundary when custom step 1 is a rest.
            queueVoiceIcon(completionPoint.x, completionPoint.y, 26 * shellScale * (showOnRiff ? 1.17 : 1) * (exportLayoutMode && event.instrument === 'cymbal' ? 1.5 : 1), event, (19 + (1 - fade) * 12) * shellScale);
            ctx.restore();
          }
        }
      }
      const lastHit = getLastRiffVoiceRepeatStep(currentStudy, event, currentAbsoluteReferenceStep);
      if (lastHit == null) return;
      const elapsedSeconds = (riffReferenceProgress - lastHit) / getReferenceStepsPerSecond(currentStudy.morph ? { ...currentStudy.morph.reference, bpm: currentStudy.reference.bpm, clockScale: currentStudy.reference.clockScale } : currentStudy.reference);
      const remaining = Math.max(0, 1 - elapsedSeconds / 0.5);
      if (remaining <= 0) return;
      const index = showOnRiff
        ? getEffectiveRiffStepStateAtReferenceStep(currentStudy, lastHit).phraseIndex
        : lastHit % stepsPerBar;
      const point = showOnRiff ? riffPoints[index] : getMeterVoicePoint(index);
      if (!point) return;
      ctx.save();
      ctx.globalAlpha = Math.min(1, remaining);
      drawVoiceImpactBloom(ctx, point.x, point.y, remaining, shellScale, 'rgba(255,209,102,0.96)');
      queueVoiceIcon(point.x, point.y, 24 * shellScale * (showOnRiff ? 1.17 : 1) * (exportLayoutMode && event.instrument === 'cymbal' ? 1.5 : 1), event);
      ctx.restore();
    });

    const symbolGroups: typeof voiceSymbols[] = [];
    for (const symbol of voiceSymbols) {
      const group = symbolGroups.find((items) => Math.hypot(items[0].x - symbol.x, items[0].y - symbol.y) < 1);
      if (group) group.push(symbol);
      else symbolGroups.push([symbol]);
    }
    for (const group of symbolGroups) {
      const events = [...new Set(group.map((symbol) => symbol.event))];
      const widths = events.map((event) => Math.max(...group.filter((symbol) => symbol.event === event).map((symbol) => symbol.size)));
      const gap = 4 * shellScale;
      let left = group[0].x - (widths.reduce((sum, width) => sum + width, 0) + gap * (events.length - 1)) / 2;
      events.forEach((event, index) => {
        const x = left + widths[index] / 2;
        for (const symbol of group.filter((item) => item.event === event)) {
          ctx.save();
          ctx.globalAlpha = symbol.alpha;
          ctx.shadowBlur = symbol.shadowBlur;
          ctx.shadowColor = symbol.shadowColor;
          if (symbol.ringRadius != null) {
            ctx.strokeStyle = '#FFD166';
            ctx.lineWidth = 2 * shellScale;
            ctx.beginPath();
            ctx.arc(x, symbol.y, symbol.ringRadius, 0, TAU);
            ctx.stroke();
          }
          drawRiffVoiceIcon(ctx, event.instrument, x, symbol.y, symbol.size);
          ctx.restore();
        }
        left += widths[index] + gap;
      });
    }

    if (metrics.timelineRect) {
      const compactMobileTimeline = isMobileRef.current;
      const timeline = metrics.timelineRect;
      const {
        x,
        y,
        width,
        height,
        topLaneY,
        bottomLaneY,
        laneHeight,
        stepWidth,
        visibleStartStep,
        visibleStepCount,
      } = timeline;
      const visibleEndStep = visibleStartStep + visibleStepCount;
      const visibleBarStart = Math.floor(visibleStartStep / metrics.stepsPerBar);
      const visibleBarEnd = Math.ceil(visibleEndStep / metrics.stepsPerBar);
      const endingGuideBarCount =
        endingCycleGuideBarCountRef.current == null
          ? null
          : Math.max(1, Math.floor(endingCycleGuideBarCountRef.current));
      const currentAbsoluteBar = Math.floor(currentAbsoluteReferenceStep / metrics.stepsPerBar);
      const currentEndingGuideBar =
        endingGuideBarCount == null
          ? null
          : ((currentAbsoluteBar % endingGuideBarCount) + endingGuideBarCount) %
            endingGuideBarCount;
      const playheadVisible =
        currentLaneReferenceStep >= visibleStartStep && currentLaneReferenceStep < visibleEndStep;
      const playheadX = playheadVisible
        ? x + (currentLaneReferenceStep - visibleStartStep + (referenceProgress % 1)) * stepWidth
        : null;

      ctx.save();
      ctx.fillStyle = `rgba(255,255,255,${0.028 * lineAlpha})`;
      ctx.strokeStyle = `rgba(255,255,255,${0.08 * lineAlpha})`;
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, x, y, width, height, 18);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      for (let barIndex = visibleBarStart; barIndex < visibleBarEnd; barIndex += 1) {
        const barStartStep = Math.max(visibleStartStep, barIndex * metrics.stepsPerBar);
        const barEndStep = Math.min(visibleEndStep, (barIndex + 1) * metrics.stepsPerBar);
        const barX = x + (barStartStep - visibleStartStep) * stepWidth;
        const barWidth = Math.max(0, (barEndStep - barStartStep) * stepWidth);
        const endingGuideBar =
          endingGuideBarCount == null
            ? null
            : ((barIndex % endingGuideBarCount) + endingGuideBarCount) % endingGuideBarCount;
        const showEndingGuideBar =
          endingGuideBarCount != null && endingGuideBarCount > 1;
        const isEndingGuideBar =
          showEndingGuideBar && endingGuideBar === endingGuideBarCount - 1;
        const isCurrentEndingGuideBar =
          showEndingGuideBar && endingGuideBar === currentEndingGuideBar;
        ctx.save();
        ctx.fillStyle = isCurrentEndingGuideBar
          ? isEndingGuideBar
            ? 'rgba(127,215,255,0.2)'
            : `${activeRiffColor}18`
          : isEndingGuideBar
            ? 'rgba(127,215,255,0.11)'
            : barIndex % 2 === 0
              ? 'rgba(255,255,255,0.012)'
              : 'rgba(255,255,255,0.028)';
        ctx.fillRect(barX, y + 10, barWidth, height - 20);
        if (endingGuideBarCount != null && barWidth > 18) {
          ctx.lineWidth = isCurrentEndingGuideBar ? 1.4 : 1;
          ctx.strokeStyle = isCurrentEndingGuideBar
            ? isEndingGuideBar
              ? 'rgba(127,215,255,0.62)'
              : `${activeRiffColor}88`
            : isEndingGuideBar
              ? 'rgba(127,215,255,0.36)'
              : 'rgba(255,255,255,0.08)';
          ctx.strokeRect(barX + 1, y + 11, Math.max(0, barWidth - 2), height - 22);
          if (isCurrentEndingGuideBar || isEndingGuideBar) {
            ctx.font = `${compactMobileTimeline ? 7 : 8}px "SF Mono", "Fira Code", monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillStyle = isEndingGuideBar ? '#7FD7FF' : 'rgba(255,255,255,0.74)';
            ctx.shadowBlur = isCurrentEndingGuideBar ? 10 * glowMultiplier : 4 * glowMultiplier;
            ctx.shadowColor = isEndingGuideBar
              ? 'rgba(127,215,255,0.34)'
              : `${activeRiffColor}55`;
            if (showEndingGuideBar || isCurrentEndingGuideBar) {
              ctx.fillText(
                isEndingGuideBar ? 'ENDING' : 'NOW',
                barX + barWidth / 2,
                y + height - (compactMobileTimeline ? 28 : 32),
              );
            }
          }
        }
        ctx.restore();
      }

      for (let step = visibleStartStep; step < visibleEndStep; step += 1) {
        const stepX = x + (step - visibleStartStep) * stepWidth;
        const phraseReferenceStep = step;
        const isDownbeat = step % metrics.stepsPerBar === 0;
        const isBeat = isReferenceBeatStart(renderStudy, step);
        const isBackbeat = isBackbeatStep(renderStudy, step);
        const phraseState = getEffectiveRiffStepStateAtReferenceStep(
          currentStudy,
          phraseReferenceStep,
        );
        const phraseIndex = phraseState.phraseIndex;
        const phraseActive = phraseState.active;
        const phraseAccent = phraseState.accented;
        const phraseRestart = isPhraseRestartAtReferenceStep(currentStudy, phraseReferenceStep);
        const forcedReset = isForcedResetAtReferenceStep(currentStudy, phraseReferenceStep);
        const freeResolution = isFreeResolutionAtReferenceStep(currentStudy, phraseReferenceStep);
        const isCurrentStep = step === currentLaneReferenceStep;
        const isSelectedOccurrence = selectedStepRef.current === phraseIndex;
        const isLandingStep = phraseState.landingSlot != null;
        const attackRemaining =
          laneAttackReferenceStepRef.current === phraseReferenceStep
            ? Math.max(
                0,
                (laneAttackUntilRef.current - now) / (phraseAccent ? 320 : 220),
              )
            : 0;
        const markerStepWithinDisplay =
          ((phraseReferenceStep % metrics.totalDisplaySteps) + metrics.totalDisplaySteps) %
          metrics.totalDisplaySteps;
        const markerFlashRemaining =
          barMarkerFlashStepRef.current === markerStepWithinDisplay
            ? Math.max(0, (barMarkerFlashUntilRef.current - now) / BAR_MARKER_FLASH_DURATION)
            : 0;
        const markerFlashStrength =
          markerFlashRemaining <= 0
            ? 0
            : markerFlashRemaining * markerFlashRemaining * (3 - 2 * markerFlashRemaining);

        ctx.save();
        ctx.fillStyle = isBackbeat
          ? 'rgba(255,136,194,0.24)'
          : isBeat
            ? 'rgba(255,255,255,0.12)'
            : subdivisionGuideVisible
              ? 'rgba(127,215,255,0.075)'
              : 'rgba(255,255,255,0.032)';
        ctx.fillRect(stepX, topLaneY, Math.max(1, stepWidth - 1), laneHeight);
        ctx.restore();

        if (subdivisionGuideVisible && !isBeat && !isBackbeat) {
          ctx.save();
          const subdivisionPulse = isCurrentStep ? 0.16 + 0.12 * (1 - Math.abs((referenceProgress % 1) - 0.5) * 2) : 0;
          ctx.fillStyle = `rgba(127,215,255,${0.14 + subdivisionPulse})`;
          ctx.fillRect(
            stepX + Math.max(0.5, stepWidth * 0.5 - 0.75),
            topLaneY + 4,
            1.5,
            Math.max(6, laneHeight - 8),
          );
          ctx.restore();
        }

        ctx.save();
        ctx.fillStyle = phraseActive
          ? `${activeRiffColor}${phraseAccent ? 'F0' : 'B8'}`
          : currentStudy.landingEditEnabled && isLandingStep
            ? 'rgba(127,215,255,0.08)'
            : 'rgba(255,255,255,0.05)';
        ctx.globalAlpha = phraseActive ? Math.min(1, 0.86 + attackRemaining * 0.25) : 1;
        ctx.fillRect(stepX, bottomLaneY, Math.max(1, stepWidth - 1), laneHeight);
        if (phraseAccent && phraseActive) {
          ctx.fillStyle = 'rgba(255,209,102,0.92)';
          ctx.fillRect(stepX, bottomLaneY, Math.max(1, stepWidth - 1), 4);
          drawDiamondMarker(
            ctx,
            stepX + Math.max(1, stepWidth - 1) / 2,
            bottomLaneY + laneHeight * 0.5,
            Math.max(2.2, Math.min(4.2, stepWidth * 0.18)),
          );
          ctx.fill();
        }
        if (currentStudy.landingEditEnabled && isLandingStep) {
          ctx.fillStyle = phraseState.overridden
            ? 'rgba(127,215,255,0.88)'
            : 'rgba(127,215,255,0.32)';
          ctx.fillRect(stepX, bottomLaneY + laneHeight - 6, Math.max(1, stepWidth - 1), 3);
        }
        if (isSelectedOccurrence) {
          ctx.strokeStyle = 'rgba(255,255,255,0.88)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(
            stepX + 0.6,
            bottomLaneY + 0.6,
            Math.max(1, stepWidth - 2),
            laneHeight - 1.2,
          );
        }
        if (currentStudy.showAlignmentMarkers && (phraseRestart || forcedReset || freeResolution)) {
          ctx.strokeStyle = forcedReset || freeResolution
            ? 'rgba(255,209,102,0.94)'
            : `${activeRiffColor}A8`;
          ctx.lineWidth = forcedReset || freeResolution ? 2.1 : 1.45;
          ctx.beginPath();
          ctx.moveTo(stepX + 0.5, topLaneY - 7);
          ctx.lineTo(stepX + 0.5, bottomLaneY + laneHeight + 8);
          ctx.stroke();
        }
        if (markerFlashRemaining > 0) {
          const markerX = stepX + stepWidth * 0.5;
          const pulseWidth =
            Math.max(10, stepWidth * (compactMobileTimeline ? 0.7 : 0.55)) +
            markerFlashStrength * Math.max(5, stepWidth * 0.28);
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = 0.14 + markerFlashStrength * 0.32;
          ctx.fillStyle = `${activeRiffColor}24`;
          ctx.fillRect(markerX - pulseWidth, y + 8, pulseWidth * 2, height - 16);
          ctx.restore();

          ctx.save();
          ctx.globalAlpha = 0.46 + markerFlashStrength * 0.36;
          ctx.shadowBlur = (16 + markerFlashStrength * 28) * glowMultiplier;
          ctx.shadowColor = `${activeRiffColor}EE`;
          ctx.strokeStyle = `${activeRiffColor}FF`;
          ctx.lineWidth = 1.8 + markerFlashStrength * 1.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(markerX, topLaneY - 7);
          ctx.lineTo(markerX, bottomLaneY + laneHeight + 8);
          ctx.stroke();
          drawDiamondMarker(
            ctx,
            markerX,
            bottomLaneY + laneHeight + 6,
            Math.max(3.5, stepWidth * 0.2) + markerFlashStrength * 1.2,
          );
          ctx.fillStyle = `${activeRiffColor}F0`;
          ctx.fill();
          ctx.restore();
        }
        if (phraseRestart) {
          ctx.fillStyle = forcedReset || freeResolution
            ? 'rgba(255,209,102,0.92)'
            : 'rgba(255,255,255,0.52)';
          drawTriangleMarker(
            ctx,
            stepX + stepWidth / 2,
            bottomLaneY - 2,
            Math.max(2.6, stepWidth * 0.18),
          );
          ctx.fill();
        }
        if (isCurrentStep) {
          ctx.strokeStyle = flashActive ? 'rgba(255,209,102,0.96)' : 'rgba(255,255,255,0.88)';
          ctx.lineWidth = flashActive ? 2 : 1.4;
          ctx.strokeRect(
            stepX + 0.6,
            topLaneY + 0.6,
            Math.max(1, stepWidth - 2),
            laneHeight * 2 + 20 - 1.2,
          );
        }
        if (
          currentStudy.showStepLabels &&
          (stepWidth >= (compactMobileTimeline ? 15 : 10) || visibleStepCount <= 64)
        ) {
          const stepCenterX = stepX + Math.max(1, stepWidth - 1) / 2;
          const stepWithinBar = ((step % metrics.stepsPerBar) + metrics.stepsPerBar) % metrics.stepsPerBar;
          const stepsPerBeat = Math.max(1, Math.round(metrics.stepsPerBar / Math.max(1, renderStudy.reference.numerator)));
          const beatNumber = Math.min(
            renderStudy.reference.numerator,
            Math.floor(stepWithinBar / stepsPerBeat) + 1,
          );
          ctx.font = `${compactMobileTimeline ? 8 : 9}px "SF Mono", "Fira Code", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = phraseActive ? 'rgba(17,17,22,0.72)' : 'rgba(255,255,255,0.34)';
          ctx.fillText(
            currentStudy.showCountLabels
              ? formatSubdivisionCountLabel(phraseIndex % visibleRiff.stepCount, stepsPerBeat)
              : String((phraseIndex % visibleRiff.stepCount) + 1),
            stepCenterX,
            bottomLaneY + laneHeight * 0.52,
          );
          if (isBeat || isDownbeat) {
            ctx.fillStyle = 'rgba(255,255,255,0.5)';
            ctx.fillText(
              String(beatNumber),
              stepCenterX,
              topLaneY + laneHeight * 0.52,
            );
          }
        }
        ctx.restore();
      }

      if (currentStudy.showPhraseBounds) {
        const sortedRestartSteps =
          resetStepCount == null
            ? (() => {
                const riffStepCount = Math.max(1, currentStudy.riff.stepCount);
                const absoluteVisibleStart = visibleStartStep;
                const absoluteVisibleEnd = visibleEndStep;
                const firstRestart =
                  Math.floor(absoluteVisibleStart / riffStepCount) * riffStepCount;
                const steps: number[] = [];
                for (
                  let restartStep = firstRestart;
                  restartStep < absoluteVisibleEnd + riffStepCount;
                  restartStep += riffStepCount
                ) {
                  steps.push(restartStep);
                }
                return steps;
              })()
            : [...phraseRestartSteps].sort((a, b) => a - b);
        const previousRestartStep =
          [...sortedRestartSteps].reverse().find((step) => step <= visibleStartStep) ??
          (sortedRestartSteps[sortedRestartSteps.length - 1] ?? 0) -
            (resetStepCount == null ? currentStudy.riff.stepCount : metrics.totalDisplaySteps);
        const visibleRestartSteps = [
          previousRestartStep,
          ...sortedRestartSteps.filter(
            (step) => step > visibleStartStep && step < visibleEndStep,
          ),
        ];
        const nextRestartAfter = (step: number) =>
          sortedRestartSteps.find((candidate) => candidate > step) ??
          (sortedRestartSteps[0] ??
            (resetStepCount == null ? currentStudy.riff.stepCount : metrics.totalDisplaySteps)) +
            (resetStepCount == null ? currentStudy.riff.stepCount : metrics.totalDisplaySteps);

        ctx.save();
        const bracketCapDepth = 9;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        visibleRestartSteps.forEach((restartStep) => {
          const nextRestartStep = nextRestartAfter(restartStep);
          const segmentStart = Math.max(visibleStartStep, restartStep);
          const segmentEnd = Math.min(visibleEndStep, nextRestartStep);
          if (segmentEnd - segmentStart <= 0.4) {
            return;
          }
          const segmentLastStep = Math.max(segmentStart, segmentEnd - 1);
          const bracketStartX =
            x + (segmentStart - visibleStartStep) * stepWidth + stepWidth * 0.5;
          const bracketEndX =
            x + (segmentLastStep - visibleStartStep) * stepWidth + stepWidth * 0.5;
          const bracketY = bottomLaneY - 11;
          if (bracketEndX - bracketStartX < 18) {
            return;
          }

          ctx.save();
          ctx.lineWidth = 1.35;
          ctx.strokeStyle = 'rgba(255,255,255,0.8)';
          ctx.shadowBlur = 10 * glowMultiplier;
          ctx.shadowColor = 'rgba(255,255,255,0.18)';
          ctx.beginPath();
          ctx.moveTo(bracketStartX, bracketY + bracketCapDepth);
          ctx.lineTo(bracketStartX, bracketY);
          ctx.lineTo(bracketEndX, bracketY);
          ctx.lineTo(bracketEndX, bracketY + bracketCapDepth);
          ctx.stroke();
          ctx.restore();

        });
        ctx.restore();
      }

      for (let barIndex = visibleBarStart; barIndex <= visibleBarEnd; barIndex += 1) {
        const boundaryStep = barIndex * metrics.stepsPerBar;
        const markerX = x + (boundaryStep - visibleStartStep) * stepWidth;
        if (markerX < x - 0.5 || markerX > x + width + 0.5) {
          continue;
        }
        const markerStepWithinDisplay =
          ((boundaryStep % metrics.totalDisplaySteps) + metrics.totalDisplaySteps) %
          metrics.totalDisplaySteps;
        const visibleBarNumber = getVisibleBarNumber(currentStudy, barIndex);
        const cycleStart = isVisibleBarCycleStart(currentStudy, barIndex);
        const markerCueEnabled =
          !currentStudy.modulation && currentStudy.showAlignmentMarkers &&
          isBarMarkerCueStep(currentStudy, boundaryStep);
        const markerFlashRemaining =
          barMarkerFlashStepRef.current === markerStepWithinDisplay
            ? Math.max(0, (barMarkerFlashUntilRef.current - now) / BAR_MARKER_FLASH_DURATION)
            : 0;
        const markerFlashStrength =
          markerFlashRemaining <= 0
            ? 0
            : markerFlashRemaining * markerFlashRemaining * (3 - 2 * markerFlashRemaining);
        const drawX = Math.max(x + 0.75, Math.min(x + width - 0.75, markerX));
        ctx.save();
        ctx.strokeStyle =
          cycleStart ? 'rgba(255,255,255,0.66)' : 'rgba(255,255,255,0.42)';
        ctx.lineWidth =
          cycleStart ? 1.45 : 1.05;
        ctx.shadowBlur = (cycleStart ? 10 : 6) * glowMultiplier;
        ctx.shadowColor = cycleStart ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.moveTo(drawX, y + 8);
        ctx.lineTo(drawX, y + height - 8);
        ctx.stroke();
        if (markerFlashRemaining > 0) {
          const pulseWidth =
            Math.max(10, stepWidth * (compactMobileTimeline ? 0.5 : 0.4)) +
            markerFlashStrength * Math.max(5, stepWidth * 0.24);
          const pulseAlpha = 0.16 + markerFlashStrength * 0.34;
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = pulseAlpha;
          ctx.fillStyle = `${activeRiffColor}24`;
          ctx.fillRect(drawX - pulseWidth, y + 8, pulseWidth * 2, height - 16);
          ctx.restore();

          ctx.save();
          ctx.globalAlpha = 0.42 + markerFlashStrength * 0.36;
          ctx.shadowBlur = (18 + markerFlashStrength * 28) * glowMultiplier;
          ctx.shadowColor = `${activeRiffColor}EE`;
          ctx.strokeStyle = `${activeRiffColor}FF`;
          ctx.lineWidth = 2 + markerFlashStrength * 1.7;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(drawX, y + 8);
          ctx.lineTo(drawX, y + height - 8);
          ctx.stroke();

          ctx.fillStyle = `${activeRiffColor}F0`;
          drawDiamondMarker(
            ctx,
            drawX,
            topLaneY - 5,
            Math.max(4, stepWidth * 0.22) + markerFlashStrength * 1.3,
          );
          ctx.fill();
          drawDiamondMarker(
            ctx,
            drawX,
            bottomLaneY + laneHeight + 5,
            Math.max(4, stepWidth * 0.22) + markerFlashStrength * 1.3,
          );
          ctx.fill();
          ctx.restore();
        }
        if (
          (markerCueEnabled || cycleStart) &&
          !compactMobileTimeline &&
          barIndex < visibleBarEnd &&
          drawX >= x + 72
        ) {
          ctx.fillStyle =
            markerFlashRemaining > 0
              ? `${activeRiffColor}F0`
              : 'rgba(255,255,255,0.72)';
          ctx.font = '8px "SF Mono", "Fira Code", monospace';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.shadowBlur = 9 * glowMultiplier;
          ctx.shadowColor =
            markerFlashRemaining > 0
              ? `${activeRiffColor}88`
              : 'rgba(255,255,255,0.24)';
          ctx.fillText(`BAR ${visibleBarNumber}`, drawX + 5, topLaneY - 14);
        }
        ctx.restore();
      }

      if (playheadX != null) {
        ctx.save();
        ctx.strokeStyle = `${activeRiffColor}AA`;
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(playheadX, topLaneY - 8);
        ctx.lineTo(playheadX, bottomLaneY + laneHeight + 10);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.font = `${compactMobileTimeline ? 9 : 10}px "SF Mono", "Fira Code", monospace`;
      ctx.textBaseline = 'top';
      ctx.shadowBlur = 8 * glowMultiplier;
      ctx.shadowColor = 'rgba(255,255,255,0.22)';
      ctx.fillStyle = 'rgba(255,255,255,0.76)';
      ctx.fillText(compactMobileTimeline ? 'BAR' : 'BAR GRID', x + 12, y + 6);
      ctx.shadowBlur = 9 * glowMultiplier;
      ctx.shadowColor = currentStudy.landingEditEnabled
        ? 'rgba(127,215,255,0.32)'
        : `${activeRiffColor}44`;
      ctx.fillStyle = currentStudy.landingEditEnabled
        ? 'rgba(225,246,255,0.88)'
        : 'rgba(255,255,255,0.86)';
      const lowerLaneLabel = currentStudy.landingEditEnabled
        ? compactMobileTimeline
          ? 'TAIL'
          : 'ENDING TAIL'
        : currentStudy.showPhraseBounds
          ? ''
          : compactMobileTimeline
            ? 'RIFF'
            : 'RIFF';
      if (lowerLaneLabel) {
        ctx.fillText(lowerLaneLabel, x + 12, bottomLaneY - 16);
      }
      ctx.shadowBlur = 8 * glowMultiplier;
      ctx.shadowColor = 'rgba(255,255,255,0.18)';
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.fillText(
        compactMobileTimeline ? 'TAP WRITE · HOLD ACCENT' : 'TAP TO WRITE · HOLD FOR ACCENT',
        x + 12,
        bottomLaneY + laneHeight + 10,
      );
      for (let barIndex = visibleBarStart; barIndex < visibleBarEnd; barIndex += 1) {
        const barStartStep = Math.max(visibleStartStep, barIndex * metrics.stepsPerBar);
        const visibleBarNumber = getVisibleBarNumber(currentStudy, barIndex);
        const barLabelX = x + (barStartStep - visibleStartStep) * stepWidth + 10;
        ctx.fillStyle = 'rgba(255,255,255,0.76)';
        ctx.shadowBlur = 8 * glowMultiplier;
        ctx.shadowColor = 'rgba(255,255,255,0.2)';
        ctx.fillText(
          compactMobileTimeline ? String(visibleBarNumber) : `BAR ${visibleBarNumber}`,
          barLabelX,
          y + height - 16,
        );
      }
      ctx.restore();
    }
    const morphCaption = riffMorphCaption(currentStudy);
    if (morphCaption && !isMobileRef.current) {
      const labelY = metrics.circleCenterY + metrics.innerRadius + 34;
      const labelWidth = Math.max(220, metrics.innerRadius * 2.5);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
      ctx.font = '11px "SF Mono", monospace';
      ctx.fillStyle = activeRiffColor;
      ctx.fillText(morphCaption.title, metrics.circleCenterX, labelY, labelWidth);
      ctx.font = '9px "SF Mono", monospace';
      ctx.fillStyle = 'rgba(255,255,255,.78)';
      ctx.fillText(morphCaption.detail, metrics.circleCenterX, labelY + 17, labelWidth);
      ctx.restore();
    }
  }, []);

  useEffect(() => {
    let frame = 0;
    let previousMorphProgress = -1e-6;
    let morphWasPlaying = false;
    let previousModulationProgress = -1e-6;
    let modulationWasPlaying = false;

    const render = (timestamp: number) => {
      const sequence = modulationExportRef.current ?? (!exportRecordingActiveRef.current ? liveModulationSequenceRef.current?.current : null);
      let currentStudy = sequence
        ? {...preserveTransitionRiffSettings(modulationExportStudyAt(sequence, playbackStateHandleRef.current.current.referenceProgress), studyRef.current), playing:studyRef.current.playing}
        : exportRecordingActiveRef.current ? morphSequenceStudyAt(studyRef.current, playbackStateHandleRef.current.current.referenceProgress) : studyRef.current;
      const playbackState = playbackStateHandleRef.current.current;
      const stepsPerSecond = getReferenceStepsPerSecond(currentStudy.morph ? { ...currentStudy.morph.reference, bpm: currentStudy.reference.bpm, clockScale: currentStudy.reference.clockScale } : currentStudy.reference);
      const displaySteps = getDisplayStepCount(currentStudy);

      const startingClock = playbackDriverRef.current
        ? advanceRiffPlaybackClock(playbackState, timestamp, sequence?.rate ?? stepsPerSecond, currentStudy.playing, sequence ? Infinity : undefined)
        : false;
      if (!playbackDriverRef.current) playbackState.wasPlaying = currentStudy.playing;

      if (sequence) currentStudy = {
        ...preserveTransitionRiffSettings(modulationExportStudyAt(sequence, playbackState.referenceProgress), studyRef.current),
        playing: studyRef.current.playing,
      };
      const currentAbsoluteReferenceStep = Math.floor(playbackState.referenceProgress);
      const currentDisplayReferenceStep =
        ((currentAbsoluteReferenceStep % displaySteps) + displaySteps) % displaySteps;
      if (
        playbackDriverRef.current &&
        currentAbsoluteReferenceStep !== playbackState.previousReferenceStep
      ) {
        onReferenceStepChangeRef.current?.(Math.floor(getInnerClockRiffProgress(displaySettingsRef.current,
          playbackState.referenceProgress, getReferenceStepsPerBar(currentStudy.reference))));
      }
      if (
        playbackDriverRef.current &&
        currentStudy.playing &&
        currentAbsoluteReferenceStep !== playbackState.previousReferenceStep
      ) {
        const referenceBeatStart = isReferenceBeatStart(currentStudy, currentAbsoluteReferenceStep);
        const backbeatStep = isBackbeatStep(currentStudy, currentAbsoluteReferenceStep);
        if (referenceBeatStart) {
          const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
          const stepsPerBar = getReferenceStepsPerBar(currentStudy.reference);
          referenceBeatFlashStepRef.current =
            ((currentAbsoluteReferenceStep % stepsPerBar) + stepsPerBar) % stepsPerBar;
          referenceBeatFlashBeatRef.current = Math.floor(
            referenceBeatFlashStepRef.current / getReferenceStepsPerBeat(currentStudy.reference),
          );
          referenceBeatFlashUntilRef.current = now + REFERENCE_BEAT_FLASH_DURATION;
        }
        if (audioEnabledRef.current && !currentStudy.modulation && currentStudy.soundEnabled && referenceBeatStart && currentStudy.referenceSoundEnabled && currentStudy.referenceGain > 0) {
          triggerReferencePulse(currentStudy.soundSettings, currentStudy.referenceGain);
        }
        if (audioEnabledRef.current && !currentStudy.modulation && currentStudy.soundEnabled && backbeatStep && currentStudy.backbeatSoundEnabled && currentStudy.referenceGain > 0) {
          triggerBackbeatAccent(currentStudy.soundSettings, currentStudy.referenceGain * 2);
        }
        if (
          audioEnabledRef.current &&
          currentStudy.soundEnabled &&
          !currentStudy.modulation && currentStudy.subdivisionSoundEnabled &&
          currentStudy.subdivisionGain > 0
        ) {
          const stepsPerBar = getReferenceStepsPerBar(currentStudy.reference);
          const subdivisionStep =
            ((currentAbsoluteReferenceStep % stepsPerBar) + stepsPerBar) % stepsPerBar;
          if (!referenceBeatStart && (currentStudy.pulseLayerSteps?.[subdivisionStep] ?? true)) {
            triggerSubdivisionPulse(currentStudy.soundSettings, currentStudy.subdivisionGain);
          }
        }
        if (
          !currentStudy.modulation && currentStudy.showAlignmentMarkers &&
          isBarMarkerCueStep(currentStudy, currentAbsoluteReferenceStep)
        ) {
          resetFlashUntilRef.current =
            (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 260;
          barMarkerFlashStepRef.current = currentDisplayReferenceStep;
          barMarkerFlashUntilRef.current =
            (typeof performance !== 'undefined' ? performance.now() : Date.now()) +
            BAR_MARKER_FLASH_DURATION;
          if (audioEnabledRef.current && currentStudy.soundEnabled) {
            triggerBarMarkerCue(currentStudy.soundSettings);
          }
        }

        const riffReferenceStep = Math.floor(getInnerClockRiffProgress(displaySettingsRef.current,
          playbackState.referenceProgress, getReferenceStepsPerBar(currentStudy.reference)));
        const pickupActive = playbackState.referenceProgress < getInnerClockPickupSteps(displaySettingsRef.current,
          getReferenceStepsPerBar(currentStudy.reference));
        const riffStepState = getEffectiveRiffStepStateAtReferenceStep(
          currentStudy,
          riffReferenceStep,
        );
        const innerClockAudioEnabled = !pickupActive;
        const voiceImpactNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const stepsPerBar = getReferenceStepsPerBar(currentStudy.reference);
        const stepsPerBeat = getReferenceStepsPerBeat(currentStudy.reference);
        const beatIndex = Math.floor(
          (((riffReferenceStep % stepsPerBar) + stepsPerBar) % stepsPerBar) /
            Math.max(1, stepsPerBeat),
        );
        const voiceCellLabel = getRiffSequenceStateAtReferenceStep(
          currentStudy,
          riffReferenceStep,
        )?.cell.label;
        if (!currentStudy.morph && innerClockAudioEnabled) getRiffPlaybackVoiceEvents(currentStudy, voiceCellLabel).forEach((event) => {
          const shouldImpact = isRiffVoiceEventAtStep(currentStudy, event, riffReferenceStep);
          if (shouldImpact) {
            voiceImpactUntilRef.current.set(getVoiceImpactKey(event), voiceImpactNow + 500);
            if (audioEnabledRef.current && currentStudy.soundEnabled) {
              triggerRiffVoiceInstrument(event.instrument, riffStepState.phraseIndex, undefined, undefined, event.midiNote);
            }
          }
        });
        if (!currentStudy.morph && !currentStudy.modulation && innerClockAudioEnabled && riffStepState.active) {
          const attackUntil =
            (typeof performance !== 'undefined' ? performance.now() : Date.now()) +
            riffAttackDuration(riffStepState.accented);
          riffAttackUntilRef.current[riffStepState.phraseIndex] =
            attackUntil;
          laneAttackReferenceStepRef.current = riffReferenceStep;
          laneAttackUntilRef.current = attackUntil;
          if (innerClockAudioEnabled && audioEnabledRef.current && currentStudy.soundEnabled && currentStudy.riff.soundEnabled) {
            if (currentStudy.lowGuitar) {
              if (!exportRecordingActiveRef.current) playLowGuitar(guitarSettingsAtStep(currentStudy, currentStudy.lowGuitar, riffReferenceStep, riffStepState.phraseIndex), riffStepState.accented, currentStudy.riff.gain);
            } else triggerRiffPulse({
              frequency: currentStudy.riff.pitchHz,
              gain: currentStudy.riff.gain,
              accented: riffStepState.accented,
              phraseIndex: riffStepState.phraseIndex,
              sound: currentStudy.soundSettings,
            });
          }
        }

        if (
          !currentStudy.morph && !currentStudy.modulation && !pickupActive && (isForcedResetAtReferenceStep(currentStudy, riffReferenceStep) ||
          isFreeResolutionAtReferenceStep(currentStudy, riffReferenceStep))
        ) {
          resetFlashUntilRef.current =
            (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 360;
          if (audioEnabledRef.current && currentStudy.soundEnabled) {
            triggerResetCue(currentStudy.soundSettings);
          }
        } else if (!pickupActive && isRiffSequenceBarBoundaryAtReferenceStep(currentStudy, riffReferenceStep)) {
          resetFlashUntilRef.current =
            (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 360;
        }

        playbackState.previousReferenceStep = currentAbsoluteReferenceStep;
      }

      if (playbackDriverRef.current && currentStudy.playing) {
        const progress = playbackState.referenceProgress;
        if (!modulationWasPlaying || progress < previousModulationProgress) previousModulationProgress = progress - 1e-6;
        if (audioEnabledRef.current && currentStudy.soundEnabled) {
          const windows = sequence ? modulationSequenceWindows(sequence, previousModulationProgress, progress)
            : [{study: currentStudy, after: previousModulationProgress, through: progress}];
          for (const window of windows) {
            const stage = preserveTransitionRiffSettings(window.study, currentStudy);
            for (const _time of modulationSubdivisionEvents(stage, window.after, window.through)) {
              triggerSubdivisionPulse(stage.soundSettings,stage.subdivisionGain);
            }
            for (const event of modulationClickEvents(stage, window.after, window.through)) {
              triggerModulationPulse(event.voice, stage.referenceGain * event.gain, undefined, undefined, stage.soundSettings);
            }
          }
        }
        previousModulationProgress = progress;
      }
      modulationWasPlaying = currentStudy.playing;

      if ((currentStudy.morph || currentStudy.modulation) && playbackDriverRef.current && currentStudy.playing) {
        const progress = playbackState.referenceProgress;
        if (!morphWasPlaying || progress < previousMorphProgress) previousMorphProgress = Math.max(-1e-6, progress - 1e-6);
        const windows = sequence ? modulationSequenceWindows(sequence, previousMorphProgress, progress)
          : [{study: currentStudy, after: previousMorphProgress, through: progress}];
        for (const window of windows) {
          const stage = preserveTransitionRiffSettings(window.study, currentStudy);
          for (const event of transformedRiffEvents(stage, window.after, window.through)) {
            riffAttackUntilRef.current[event.index] = performance.now() + riffAttackDuration(event.accented);
            if (audioEnabledRef.current && stage.soundEnabled && !stage.modulation?.hideRiff && stage.riff.soundEnabled) triggerRiffPulse({ frequency: stage.riff.pitchHz, gain: stage.riff.gain, accented: event.accented, phraseIndex: event.index, sound: stage.soundSettings });
          }
        }
        previousMorphProgress = progress;
      } else previousMorphProgress = playbackState.referenceProgress - 1e-6;
      morphWasPlaying = currentStudy.playing;
      draw();
      if (startingClock) {
        // First-use sound and canvas setup must not shorten the first step.
        playbackState.lastTimestamp = Math.max(timestamp, performance.now());
      }
      frame = window.requestAnimationFrame(render);
    };

    frame = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(frame);
  }, [draw]);

  useEffect(() => {
    draw();
  }, [
    draw,
    study,
    viewModeOverride,
    layoutBottomInset,
    laneWindowStartStep,
    laneWindowStepCount,
    endingCycleGuideBarCount,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    (canvas as any).__exportPng = async ({
      aspect = 'landscape',
      scale = 2,
    }: {
      aspect?: 'landscape' | 'square' | 'portrait' | 'story';
      scale?: 1 | 2 | 4;
    } = {}) => {
      const exportAspects = {
        landscape: { width: 1920, height: 1080 },
        square: { width: 1080, height: 1080 },
        portrait: { width: 1080, height: 1350 },
        story: { width: 1080, height: 1920 },
      } as const;
      const exportSpec = exportAspects[aspect];
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = exportSpec.width * scale;
      exportCanvas.height = exportSpec.height * scale;
      const exportCtx = exportCanvas.getContext('2d');

      if (!exportCtx) {
        return;
      }

      exportCtx.fillStyle = '#111116';
      exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

      const sourceWidth = canvas.width;
      const sourceHeight = canvas.height;
      const containScale = Math.min(
        exportCanvas.width / sourceWidth,
        exportCanvas.height / sourceHeight,
      );
      const drawWidth = sourceWidth * containScale;
      const drawHeight = sourceHeight * containScale;
      const offsetX = (exportCanvas.width - drawWidth) / 2;
      const offsetY = (exportCanvas.height - drawHeight) / 2;

      exportCtx.imageSmoothingEnabled = true;
      exportCtx.imageSmoothingQuality = 'high';
      // Keep snapshot exports at their existing strip position.
      draw(true);
      try {
        exportCtx.drawImage(canvas, offsetX, offsetY, drawWidth, drawHeight);
      } finally {
        draw();
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const link = document.createElement('a');
      link.href = exportCanvas.toDataURL('image/png');
      link.download = `riff-cycle-${aspect}-${scale}x-${timestamp}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };

    (canvas as any).__exportVideo = async ({
      durationSeconds = 8,
      aspect = 'landscape',
      transitionPlan = null,
    }: {
      transitionPlan?: ModulationTransitionPlan | null;
      durationSeconds?: VideoExportDuration;
      aspect?: VideoExportAspect;
    } = {}) => {
      if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
        throw new Error('Video export is not supported in this browser.');
      }

      if (studyRef.current.lowGuitar && !studyRef.current.morph && !studyRef.current.modulation) {
        await prepareLowGuitar();
        silenceLowGuitar();
      }
      modulationExportRef.current = transitionPlan ? fitModulationSequence(transitionPlan, durationSeconds) : null;
      const recordingPreroll = transitionPlan ? 0 : CANVAS_EXPORT_PREROLL_SECONDS;
      const recordingDuration = modulationExportRef.current?.seconds ?? (morphSequenceDuration(studyRef.current) ? morphSequenceDuration(studyRef.current) + CANVAS_EXPORT_PREROLL_SECONDS : durationSeconds);
      exportVideoSizeRef.current = VIDEO_EXPORT_SIZES[aspect];
      exportRecordingActiveRef.current = true;
      let stream: MediaStream | null = null;
      try {
        const playbackState = playbackStateHandleRef.current.current;
        playbackState.referenceProgress = 0;
        playbackState.lastTimestamp = null;
        playbackState.previousReferenceStep = -1;
        playbackState.wasPlaying = false;
        resetFlashUntilRef.current = 0;
        referenceBeatFlashUntilRef.current = 0;
        referenceBeatFlashStepRef.current = null;
        referenceBeatFlashBeatRef.current = null;
        barMarkerFlashUntilRef.current = 0;
        barMarkerFlashStepRef.current = null;
        riffAttackUntilRef.current = [];
        voiceImpactUntilRef.current.clear();
        laneAttackUntilRef.current = 0;
        laneAttackReferenceStepRef.current = null;
        studyRef.current = {
          ...studyRef.current,
          playing: false,
        };
        draw();
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

        const recordingFormat = getCanvasRecordingFormat();

        stream = addAudioToCanvasStream(
          canvas.captureStream(CANVAS_RECORDING_FRAME_RATE),
          createRiffCycleExportAudioStream(
            studyRef.current,
            recordingDuration,
            recordingPreroll,
            displaySettingsRef.current,
            modulationExportRef.current,
          ),
        );
        const recorder = new MediaRecorder(stream, {
          mimeType: recordingFormat.mimeType,
          videoBitsPerSecond: CANVAS_RECORDING_VIDEO_BITS_PER_SECOND,
          ...(studyRef.current.modulation ? { audioBitsPerSecond: 320_000 } : {}),
        });
        const chunks: BlobPart[] = [];

        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            chunks.push(event.data);
          }
        };

        const recordingPromise = recordMediaRecorderForDuration(recorder, recordingDuration);
        window.setTimeout(() => {
          playbackState.lastTimestamp = null;
          playbackState.previousReferenceStep = -1;
          playbackState.wasPlaying = false;
          studyRef.current = {
            ...studyRef.current,
            playing: true,
          };
        }, recordingPreroll * 1000);
        await recordingPromise;

        const blob = new Blob(chunks, { type: recordingFormat.mimeType });
        const download = await prepareCanvasRecordingDownload(blob, recordingFormat);
        const url = URL.createObjectURL(download.blob);
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const link = document.createElement('a');
        link.href = url;
        link.download = `riff-cycle-${aspect}-${Number(recordingDuration.toFixed(2))}s-${timestamp}.${download.extension}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } finally {
        stream?.getTracks().forEach((track) => track.stop());
        modulationExportRef.current = null;
        exportRecordingActiveRef.current = false;
        exportVideoSizeRef.current = null;
        draw();
      }
    };

    return () => {
      delete (canvas as any).__exportPng;
      delete (canvas as any).__exportVideo;
    };
  }, []);

  useEffect(() => {
    if (!restartInitializedRef.current) {
      restartInitializedRef.current = true;
      draw();
      return;
    }
    const playbackState = playbackStateHandleRef.current.current;
    playbackState.referenceProgress = 0;
    playbackState.previousReferenceStep = -1;
    playbackState.lastTimestamp = null;
    riffAttackUntilRef.current = [];
    referenceBeatFlashUntilRef.current = 0;
    voiceImpactUntilRef.current.clear();
    playbackState.wasPlaying = studyRef.current.playing;
    laneAttackReferenceStepRef.current = null;
    laneAttackUntilRef.current = 0;
    resetFlashUntilRef.current =
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 260;
    draw();
  }, [draw, restartToken]);

  const applyStepPaint = useCallback(
    (stepIndex: number) => {
      const nextActive = paintActiveRef.current;
      if (nextActive == null) {
        return;
      }
      if (paintedStepsRef.current.has(stepIndex)) {
        return;
      }
      paintedStepsRef.current.add(stepIndex);
      onSelectStep(stepIndex);
      onSetStepActive(stepIndex, nextActive);
    },
    [onSelectStep, onSetStepActive],
  );

  const applyLandingPaint = useCallback(
    (slotIndex: number) => {
      const nextActive = paintActiveRef.current;
      if (nextActive == null) {
        return;
      }
      if (paintedStepsRef.current.has(slotIndex)) {
        return;
      }
      paintedStepsRef.current.add(slotIndex);
      onSetLandingStepActive(slotIndex, nextActive);
    },
    [onSetLandingStepActive],
  );

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimeoutRef.current != null) {
      window.clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
  }, []);

  const clearPointerPaint = useCallback((event?: ReactPointerEvent<HTMLCanvasElement>) => {
    clearLongPressTimer();
    pendingLongPressRef.current = null;
    if (event && canvasRef.current?.hasPointerCapture(event.pointerId)) {
      canvasRef.current.releasePointerCapture(event.pointerId);
    }
    activePointerIdRef.current = null;
    paintActiveRef.current = null;
    paintedStepsRef.current.clear();
  }, [clearLongPressTimer]);

  const findPulseLayerHit = useCallback(
    (
      metrics: ReturnType<typeof getRiffCycleCanvasMetrics>,
      x: number,
      y: number,
    ): number | null => {
      const currentStudy = studyRef.current;
      if (!currentStudy.pulseLayerVisible) {
        return null;
      }
      const pulseStepCount = Math.max(1, getReferenceStepsPerBar(currentStudy.reference));
      const pulseRadius = metrics.outerRadius;
      for (let index = 0; index < pulseStepCount; index += 1) {
        if (isReferenceBeatStart(currentStudy, index)) {
          continue;
        }
        const point = currentStudy.pulseLayerEnabled
          ? getPulseLayerPoint(
              metrics.circleCenterX,
              metrics.circleCenterY,
              pulseRadius,
              index,
              pulseStepCount,
            )
          : metrics.referencePerimeterPoints[index];
        if (!point || (!currentStudy.pulseLayerEnabled && currentStudy.reference.numerator > 32)) {
          continue;
        }
        const hitX = point.x;
        const hitY = point.y;
        if (Math.hypot(x - hitX, y - hitY) <= (isMobileRef.current ? 13 : 11)) {
          return index;
        }
      }
      return null;
    },
    [],
  );

  const findMeterBeatHit = useCallback(
    (
      metrics: ReturnType<typeof getRiffCycleCanvasMetrics>,
      x: number,
      y: number,
    ): number | null => {
      const currentStudy = studyRef.current;
      if (!currentStudy.showReferenceRing) {
        return null;
      }

      if (currentStudy.riffSequenceEnabled) {
        const hitRadius = isMobileRef.current ? 24 : 16;
        for (let index = 0; index < metrics.referencePerimeterPoints.length; index += 1) {
          const point = metrics.referencePerimeterPoints[index];
          if (Math.hypot(x - point.x, y - point.y) <= hitRadius) {
            return index + 1;
          }
        }
      }

      for (let index = 0; index < metrics.referenceVertices.length; index += 1) {
        const vertex = metrics.referenceVertices[index];
        if (Math.hypot(x - vertex.x, y - vertex.y) <= (isMobileRef.current ? 26 : 18)) {
          return currentStudy.riffSequenceEnabled
            ? index * getReferenceStepsPerBeat(currentStudy.reference) + 1
            : index + 1;
        }
      }
      return null;
    },
    [],
  );

  const findVoiceBeatHit = useCallback(
    (
      metrics: ReturnType<typeof getRiffCycleCanvasMetrics>,
      x: number,
      y: number,
    ): number | null => {
      for (let index = 0; index < metrics.referenceVertices.length; index += 1) {
        const vertex = metrics.referenceVertices[index];
        if (Math.hypot(x - vertex.x, y - vertex.y) <= (isMobileRef.current ? 34 : 24)) {
          return index;
        }
      }
      return null;
    },
    [],
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }

      shapePress.current = null;
      const rect = canvas.getBoundingClientRect();
      const effectiveLaneWindowStartStep = getEffectiveLaneWindowStartStep(
        studyRef.current,
        Math.floor(getInnerClockRiffProgress(displaySettingsRef.current, playbackStateHandleRef.current.current.referenceProgress, getReferenceStepsPerBar(studyRef.current.reference))),
        laneWindowStartStepRef.current,
        laneWindowStepCountRef.current,
      );
      const metrics = getRiffCycleCanvasMetrics(
        studyRef.current,
        rect.width,
        rect.height,
        isMobileRef.current,
        layoutTopInsetRef.current,
        layoutBottomInsetRef.current,
        effectiveLaneWindowStartStep,
        laneWindowStepCountRef.current,
      );
      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;
      if (denseCenter != null) {
        closeDenseEditor();
        clearPointerPaint(event);
        return;
      }
      const currentStudy = studyRef.current;
      if (currentStudy.modulation) {
        const m = currentStudy.modulation;
        const relation = modulationRelationship(currentStudy);
        const layout = modulationShapeLayout(m.adopted ? 1 : 0);
        const riffPoints = getRiffPhrasePoints(m.riffGrid && currentStudy.morph ? {...currentStudy,morph:undefined} : currentStudy,
          metrics.circleCenterX,metrics.circleCenterY,metrics.outerRadius*.245).filter(p=>p.active);
        const pulsePoints = (count: number, radius: number, origin: number) => Array.from({length:Math.min(count,96)},(_,i)=>{
          const angle=(origin/relation.cycleSteps+i/count)*TAU-Math.PI/2;
          return {x:metrics.circleCenterX+Math.cos(angle)*radius,y:metrics.circleCenterY+Math.sin(angle)*radius};
        });
        const hitShape = hitsRiffShape(riffPoints,localX,localY) ||
          hitsRiffShape(pulsePoints(relation.sourceBeats,metrics.outerRadius*layout.sourceRadius,m.sourceOrigin ?? 0),localX,localY,false) ||
          hitsRiffShape(pulsePoints(relation.newBeats,metrics.outerRadius*layout.newRadius,m.origin),localX,localY,false);
        clearPointerPaint(event);
        if (shapeEditor && hitShape) {
          shapePress.current = {x:event.clientX,y:event.clientY,pointerId:event.pointerId};
          canvas.setPointerCapture(event.pointerId);
        }
        return;
      }
      const visiblePhrase = getVisibleRiffPhraseAtReferenceStep(currentStudy,
        Math.floor(getInnerClockRiffProgress(displaySettingsRef.current, playbackStateHandleRef.current.current.referenceProgress, getReferenceStepsPerBar(studyRef.current.reference))));
      if (isMobileRef.current && currentStudy.viewMode !== 'unwrapped' &&
          visiblePhrase.stepCount > 60 && !voiceEditModeRef.current &&
          !overlayEditModeRef.current && !currentStudy.landingEditEnabled &&
          Math.abs(Math.hypot(localX - metrics.circleCenterX, localY - metrics.circleCenterY) - metrics.innerRadius) < 28) {
        const angle = (Math.atan2(localY - metrics.circleCenterY, localX - metrics.circleCenterX) + Math.PI / 2 - ((currentStudy.riff.rotationOffset % 360) / 360) * TAU + TAU) % TAU;
        const index = Math.round(angle / TAU * visiblePhrase.stepCount) % visiblePhrase.stepCount;
        setDenseCenter(index);
        onSelectStep(index);
        clearPointerPaint(event);
        return;
      }
      if (voiceEditModeRef.current && onToggleVoiceBeat) {
        const voiceBeatHit = findVoiceBeatHit(metrics, localX, localY);
        if (voiceBeatHit != null) {
          onToggleVoiceBeat(voiceBeatHit);
          onSelectStep(null);
          clearPointerPaint(event);
          return;
        }
      }
      const pulseHit = findPulseLayerHit(metrics, localX, localY);
      if (pulseHit != null && voiceEditModeRef.current && onToggleVoiceReferenceSubdivision) {
        onToggleVoiceReferenceSubdivision(pulseHit);
        onSelectStep(null);
        clearPointerPaint(event);
        return;
      }
      if (pulseHit != null && onTogglePulseLayerStep) {
        onTogglePulseLayerStep(pulseHit);
        onSelectStep(null);
        clearPointerPaint(event);
        return;
      }
      const meterBeatHit = findMeterBeatHit(metrics, localX, localY);
      if (meterBeatHit != null && onToggleMeterBeat) {
        onToggleMeterBeat(meterBeatHit);
        onSelectStep(null);
        clearPointerPaint(event);
        return;
      }
      if (currentStudy.morph && !currentStudy.modulation && onSetMorphGroup && currentStudy.showPhraseGroupings) {
        const points=getRiffPhrasePoints(currentStudy,metrics.circleCenterX,metrics.circleCenterY,metrics.innerRadius).filter(p=>p.accented).sort((a,b)=>a.index-b.index);
        for(let group=0;group<points.length;group++){
          const a=points[group],b=points[(group+1)%points.length];
          const end=b.angle+(group===points.length-1?TAU:0);
          const angle=(a.angle+end)/2,radius=metrics.innerRadius+(currentStudy.riff.stepCount>24?19:16);
          if(Math.hypot(localX-(metrics.circleCenterX+Math.cos(angle)*radius),localY-(metrics.circleCenterY+Math.sin(angle)*radius))<18){
            setEditingMorphGroup(group);clearPointerPaint(event);return;
          }
        }
      }
      const hit = findRiffCycleHit(
        studyRef.current,
        metrics,
        localX,
        localY,
      );

      if (!hit || hit.stepIndex == null) {
        onSelectStep(null);
        clearPointerPaint(event);
        // Like Study, a tap on the shape or its ring opens the editor on release.
        // Step, voice and meter hits above retain their direct-edit behavior.
        const bodyHit = currentStudy.morph
          ? hitsRiffShape(getRiffPhrasePoints(currentStudy,metrics.circleCenterX,metrics.circleCenterY,metrics.innerRadius).filter(p=>p.accented),localX,localY)
          : hit?.target === 'riff-ring' || Math.hypot(localX - metrics.circleCenterX, localY - metrics.circleCenterY) < metrics.innerRadius;
        if (shapeEditor && currentStudy.viewMode !== 'unwrapped' && bodyHit) {
          shapePress.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
          canvas.setPointerCapture(event.pointerId);
        }
        return;
      }

      if (currentStudy.morph && hit?.stepIndex != null) {
        const index=hit.stepIndex;
        if(morphPress.current)window.clearTimeout(morphPress.current.timer);
        const press={index,x:event.clientX,y:event.clientY,timer:0,held:false};
        if(currentStudy.riff.accents[index] && onSetMorphGroup){
          press.timer=window.setTimeout(()=>{
            if(morphPress.current!==press)return;
            press.held=true;
            const group=currentStudy.riff.accents.slice(0,index+1).filter(Boolean).length-1;
            setEditingMorphGroup(group);
          },380);
        }
        morphPress.current=press;canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (voiceEditModeRef.current && onToggleVoiceSubdivision) {
        onToggleVoiceSubdivision(hit.stepIndex);
        onSelectStep(hit.stepIndex);
        clearPointerPaint(event);
        return;
      }

      const landingSlot =
        studyRef.current.landingEditEnabled && hit.displayStep != null
          ? getLandingSlotAtReferenceStep(studyRef.current, hit.displayStep)
          : null;
      const editingLanding = landingSlot != null;
      const editablePhraseStep = canEditRiffStep(studyRef.current, hit.stepIndex);

      if (!editingLanding && !editablePhraseStep) {
        onSelectStep(hit.stepIndex);
        clearPointerPaint(event);
        return;
      }

      if (event.metaKey && !isMobileRef.current && event.pointerType === 'mouse') {
        const clickedStepIndex = hit.stepIndex;
        onSelectStep(clickedStepIndex);
        if (commandClickTimeoutRef.current != null) {
          window.clearTimeout(commandClickTimeoutRef.current);
        }
        commandClickTimeoutRef.current = window.setTimeout(() => {
          commandClickTimeoutRef.current = null;
          if (editingLanding) {
            onToggleLandingAccent(landingSlot);
          } else {
            onToggleAccent(clickedStepIndex);
          }
        }, 240);
        clearPointerPaint(event);
        return;
      }

      if (event.altKey || event.shiftKey) {
        onSelectStep(hit.stepIndex);
        if (editingLanding) {
          onToggleLandingAccent(landingSlot);
        } else {
          onToggleAccent(hit.stepIndex);
        }
        clearPointerPaint(event);
        return;
      }

      const nextActive = editingLanding
        ? getEffectiveRiffStepStateAtReferenceStep(studyRef.current, hit.displayStep ?? hit.stepIndex).active
          ? false
          : true
        : !Boolean(studyRef.current.riff.activeSteps[hit.stepIndex]);
      activePointerIdRef.current = event.pointerId;
      paintActiveRef.current = nextActive;
      paintedStepsRef.current.clear();
      canvas.setPointerCapture(event.pointerId);

      const touchLike = isMobileRef.current && event.pointerType !== 'mouse';
      if (touchLike) {
        clearLongPressTimer();
        pendingLongPressRef.current = {
          pointerId: event.pointerId,
          stepIndex: hit.stepIndex,
          landingSlot,
          x: event.clientX,
          y: event.clientY,
          nextActive,
          longPressed: false,
        };
        longPressTimeoutRef.current = window.setTimeout(() => {
          const pending = pendingLongPressRef.current;
          if (!pending || pending.pointerId !== event.pointerId) {
            return;
          }
          pending.longPressed = true;
          onSelectStep(pending.stepIndex);
          if (editingLanding && pending.landingSlot != null) {
            onToggleLandingAccent(pending.landingSlot);
          } else {
            onToggleAccent(pending.stepIndex);
          }
          paintActiveRef.current = null;
        }, 320);
        return;
      }

      if (editingLanding && landingSlot != null) {
        applyLandingPaint(landingSlot);
      } else {
        applyStepPaint(hit.stepIndex);
      }
    },
    [
      shapeEditor,
      applyLandingPaint,
      applyStepPaint,
      clearLongPressTimer,
      clearPointerPaint,
      onSelectStep,
      onToggleAccent,
      onToggleLandingAccent,
      denseCenter,
      closeDenseEditor,
      onToggleMeterBeat,
      onTogglePulseLayerStep,
      onToggleVoiceBeat,
      onToggleVoiceReferenceSubdivision,
      onToggleVoiceSubdivision,
      findMeterBeatHit,
      findPulseLayerHit,
      findVoiceBeatHit,
    ],
  );

  const handleDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLCanvasElement>) => {
      if (!event.metaKey || isMobileRef.current || !onAddDetachedNote) {
        return;
      }
      if (commandClickTimeoutRef.current != null) {
        window.clearTimeout(commandClickTimeoutRef.current);
        commandClickTimeoutRef.current = null;
      }
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const effectiveLaneWindowStartStep = getEffectiveLaneWindowStartStep(
        studyRef.current,
        Math.floor(getInnerClockRiffProgress(displaySettingsRef.current, playbackStateHandleRef.current.current.referenceProgress, getReferenceStepsPerBar(studyRef.current.reference))),
        laneWindowStartStepRef.current,
        laneWindowStepCountRef.current,
      );
      const hit = findRiffCycleHit(
        studyRef.current,
        getRiffCycleCanvasMetrics(
          studyRef.current,
          rect.width,
          rect.height,
          isMobileRef.current,
          layoutTopInsetRef.current,
          layoutBottomInsetRef.current,
          effectiveLaneWindowStartStep,
          laneWindowStepCountRef.current,
        ),
        event.clientX - rect.left,
        event.clientY - rect.top,
      );
      if (hit?.stepIndex == null || !canEditRiffStep(studyRef.current, hit.stepIndex)) {
        return;
      }
      event.preventDefault();
      onSelectStep(hit.stepIndex);
      onAddDetachedNote(hit.stepIndex);
    },
    [onAddDetachedNote, onSelectStep],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      if(morphPress.current && Math.hypot(event.clientX-morphPress.current.x,event.clientY-morphPress.current.y)>10){window.clearTimeout(morphPress.current.timer);morphPress.current=null;}

      const bodyPress = shapePress.current;
      if (bodyPress && bodyPress.pointerId === event.pointerId &&
          Math.hypot(event.clientX - bodyPress.x, event.clientY - bodyPress.y) > 10) {
        shapePress.current = null;
      }
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }

      const activePointerId = activePointerIdRef.current;
      if (activePointerId != null && activePointerId !== event.pointerId) {
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const effectiveLaneWindowStartStep = getEffectiveLaneWindowStartStep(
        studyRef.current,
        Math.floor(getInnerClockRiffProgress(displaySettingsRef.current, playbackStateHandleRef.current.current.referenceProgress, getReferenceStepsPerBar(studyRef.current.reference))),
        laneWindowStartStepRef.current,
        laneWindowStepCountRef.current,
      );
      const metrics = getRiffCycleCanvasMetrics(
        studyRef.current,
        rect.width,
        rect.height,
        isMobileRef.current,
        layoutTopInsetRef.current,
        layoutBottomInsetRef.current,
        effectiveLaneWindowStartStep,
        laneWindowStepCountRef.current,
      );
      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;
      const hit = findRiffCycleHit(
        studyRef.current,
        metrics,
        localX,
        localY,
      );
      const pulseHit = findPulseLayerHit(metrics, localX, localY);
      const meterBeatHit = findMeterBeatHit(metrics, localX, localY);

      if (activePointerId == null) {
        if (!isMobileRef.current) {
          hoveredStepRef.current = hit?.stepIndex ?? null;
          canvas.style.cursor =
            hit?.stepIndex != null || pulseHit != null || meterBeatHit != null ? 'pointer' : 'default';
        }
        return;
      }

      const pending = pendingLongPressRef.current;
      if (pending && pending.pointerId === event.pointerId && !pending.longPressed) {
        const distance = Math.hypot(event.clientX - pending.x, event.clientY - pending.y);
        if (distance > 10) {
          clearLongPressTimer();
          pendingLongPressRef.current = null;
          if (pending.landingSlot != null && studyRef.current.landingEditEnabled) {
            applyLandingPaint(pending.landingSlot);
          } else {
            applyStepPaint(pending.stepIndex);
          }
        } else {
          return;
        }
      }

      if (hit?.stepIndex != null) {
        const landingSlot =
          studyRef.current.landingEditEnabled && hit.displayStep != null
            ? getLandingSlotAtReferenceStep(studyRef.current, hit.displayStep)
            : null;
        if (landingSlot != null) {
          applyLandingPaint(landingSlot);
        } else {
          applyStepPaint(hit.stepIndex);
        }
      }
    },
    [applyLandingPaint, applyStepPaint, clearLongPressTimer, findMeterBeatHit, findPulseLayerHit],
  );

  const handlePointerLeave = useCallback(() => {
    shapePress.current = null;
    if (activePointerIdRef.current != null) {
      return;
    }

    hoveredStepRef.current = null;
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.style.cursor = 'default';
    }
  }, []);

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      const morphTap=morphPress.current;
      if(morphTap){
        window.clearTimeout(morphTap.timer);morphPress.current=null;
        if(!morphTap.held && event.type!=='pointercancel' && Math.hypot(event.clientX-morphTap.x,event.clientY-morphTap.y)<=10)onToggleAccent(morphTap.index);
        return;
      }
      const bodyPress = shapePress.current;
      shapePress.current = null;
      if (bodyPress && bodyPress.pointerId === event.pointerId && event.type !== 'pointercancel' &&
          Math.hypot(event.clientX - bodyPress.x, event.clientY - bodyPress.y) <= 10) {
        requestShapeEditor();
      }
      const pending = pendingLongPressRef.current;
      if (pending && pending.pointerId === event.pointerId && !pending.longPressed) {
        clearLongPressTimer();
        pendingLongPressRef.current = null;
        onSelectStep(pending.stepIndex);
        if (pending.landingSlot != null && studyRef.current.landingEditEnabled) {
          onSetLandingStepActive(pending.landingSlot, pending.nextActive);
        } else {
          onSetStepActive(pending.stepIndex, pending.nextActive);
        }
      }
      clearPointerPaint(event);
    },
    [clearLongPressTimer, clearPointerPaint, onSelectStep, onSetLandingStepActive, onSetStepActive, requestShapeEditor],
  );

  const handleContextMenu = useCallback(
    (event: ReactMouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const effectiveLaneWindowStartStep = getEffectiveLaneWindowStartStep(
        studyRef.current,
        Math.floor(getInnerClockRiffProgress(displaySettingsRef.current, playbackStateHandleRef.current.current.referenceProgress, getReferenceStepsPerBar(studyRef.current.reference))),
        laneWindowStartStepRef.current,
        laneWindowStepCountRef.current,
      );
      const hit = findRiffCycleHit(
        studyRef.current,
        getRiffCycleCanvasMetrics(
          studyRef.current,
          rect.width,
          rect.height,
          isMobileRef.current,
          layoutTopInsetRef.current,
          layoutBottomInsetRef.current,
          effectiveLaneWindowStartStep,
          laneWindowStepCountRef.current,
        ),
        event.clientX - rect.left,
        event.clientY - rect.top,
      );

      if (hit?.stepIndex != null) {
        event.preventDefault();
        onSelectStep(hit.stepIndex);
        const landingSlot =
          studyRef.current.landingEditEnabled && hit.displayStep != null
            ? getLandingSlotAtReferenceStep(studyRef.current, hit.displayStep)
            : null;
        if (landingSlot != null) {
          onToggleLandingAccent(landingSlot);
        } else {
          onToggleAccent(hit.stepIndex);
        }
      }
    },
    [onSelectStep, onToggleAccent, onToggleLandingAccent],
  );

  const magnifiedRiff = getVisibleRiffPhraseAtReferenceStep(study,
    Math.floor(getInnerClockRiffProgress(displaySettingsRef.current, playbackStateHandleRef.current.current.referenceProgress, getReferenceStepsPerBar(studyRef.current.reference))));
  return (
    <>
    <canvas
      data-guide={study.modulation || study.morph ? 'riff-mode-canvas' : undefined}
      ref={(node) => {
        canvasRef.current = node;
        if (externalCanvasRef) {
          externalCanvasRef.current = node;
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={handleContextMenu}
      onDoubleClick={handleDoubleClick}
      className={className ?? 'absolute inset-0 h-full w-full'}
      tabIndex={shapeEditor ? 0 : undefined}
      title={shapeEditor ? 'Tap the shape to edit Riff, Bar, Ending and color' : undefined}
      aria-label={shapeEditor ? (study.modulation ? `Riff modulation canvas. ${modulationPlaybackStage(study) === 'original' ? 'Original pulse and riff are highlighted; the proposed pulse stays visible but dimmed. Preview plays both pulses.' : `${modulationRelationship(study).sourceBeats} original beats and ${modulationRelationship(study).newBeats} new beats share one subdivision grid. The new pulse is ${study.modulation.adopted ? 'the main shape' : 'the inner shape'}.`} Tap or press Enter to edit.` : study.morph ? `Riff Morph canvas. ${Object.values(riffMorphCaption(study) ?? {}).join('. ')}. Tap or press Enter to edit.` : 'Riff canvas. Tap the shape to open the editor, or press Enter. Tap nodes to edit hits.') : undefined}
      onKeyDown={event => { if (shapeEditor && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); requestShapeEditor(); } }}
      style={{ touchAction: 'none' }}
    />
    {editingMorphGroup !== null && study.morph && onSetMorphGroup && createPortal(
      <CanvasEditorDialog mobileCompact title={`Group ${editingMorphGroup+1}`} color={study.riff.color} onClose={()=>setEditingMorphGroup(null)}>
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Fewer group subdivisions" className="h-9 w-9 rounded-lg border border-white/15 text-white" onClick={()=>onSetMorphGroup(editingMorphGroup,Math.max(1,(morphGroupCounts(study)[editingMorphGroup] ?? 1)-1))}>−</button>
          <label className="flex-1 text-center text-[10px] text-white/60">Subdivisions<input aria-label="Group subdivisions" type="number" min="1" max="94" value={morphGroupCounts(study)[editingMorphGroup] ?? 1} onChange={event=>onSetMorphGroup(editingMorphGroup,Number(event.target.value))} className="block w-full rounded-lg bg-white/5 p-2 text-center text-sm text-white" /></label>
          <button type="button" aria-label="More group subdivisions" className="h-9 w-9 rounded-lg border border-white/15 text-white" onClick={()=>onSetMorphGroup(editingMorphGroup,(morphGroupCounts(study)[editingMorphGroup] ?? 1)+1)}>+</button>
        </div>
        <p className="mt-2 text-[9px] text-white/40">Only this group changes. Accent timing stays fixed.</p>
      </CanvasEditorDialog>,document.body)}
    {(guideEditorOpen ?? shapeEditorOpen) && shapeEditor && createPortal(
      <CanvasEditorDialog mobileCompact headerActions={shapeHeaderActions} guideMode={guideEditorOpen === true || shapeEditorGuideActive} title={voiceEditMode ? "Voices" : study.modulation ? "Modulate" : study.morph ? "Morph" : "Edit Riff"} color={study.riff.color} colorControl={shapeColorControl} onClose={() => { if (voiceEditMode) onCloseVoices?.(); setShapeEditorOpen(false); }}>
        {shapeEditor}
      </CanvasEditorDialog>, document.body)}
    {denseCenter != null && isMobile && magnifiedRiff.stepCount > 60 && (
      <DenseRiffStepEditor riff={magnifiedRiff} center={denseCenter % magnifiedRiff.stepCount}
        selected={selectedStep} onCenter={setDenseCenter} onSelect={onSelectStep}
        onSetActive={onSetStepActive} onAccent={onToggleAccent}
        canEdit={(index) => canEditRiffStep(study, index)} onClose={closeDenseEditor} />
    )}
    </>
  );
}
