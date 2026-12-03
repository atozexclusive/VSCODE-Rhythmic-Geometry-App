import { getNoteOrderOffset } from './noteOrder';
import { ORBIT_DESIGNED_INSTRUMENTS, isOrbitDesignedInstrument, isOrbitInstrumentReady, prepareOrbitInstrument, requestOrbitInstrument, releaseOrbitInstrumentContext, scheduleDesignedOrbitInstrument } from './orbitInstruments';
// ============================================================
// Orbital Polymeter — Audio Engine
// Every rotation triggers audio. At high speeds, transitions
// from discrete beeps to sustained chord tones.
// ============================================================

import { type EngineState, type OrbitCountMode } from './orbitalEngine';
import { getOrbitAudioExportPlan, type OrbitAudioExportOptions } from './orbitAudioTimeline';

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let outputLimiter: DynamicsCompressorNode | null = null;
let recordingDestination: MediaStreamAudioDestinationNode | null = null;
let triggerCount = 0;
let triggerWindowStart = 0;
let currentTriggerRate = 0; // triggers per second
const lastAudibleTriggerByVoice = new Map<number, number>();
let muted = false;

const MASTER_GAIN_CEILING = 0.5;
const DENSE_TRIGGER_RATE = 35;
const VERY_DENSE_TRIGGER_RATE = 85;
const EXTREME_TRIGGER_RATE = 150;
const LIVE_TRIGGER_LOOKAHEAD_SECONDS = 0.012;
const STANDARD_NOTE_ATTACK_SECONDS = 0.004;
const STANDARD_NOTE_RELEASE_SECONDS = 0.08;
const STANDARD_NOTE_SILENCE_SECONDS = 0.095;

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export const SCALE_PRESETS = {
  majorPentatonic: { label: 'Major Pentatonic', intervals: [0, 2, 4, 7, 9] },
  minorPentatonic: { label: 'Minor Pentatonic', intervals: [0, 3, 5, 7, 10] },
  dorian: { label: 'Dorian', intervals: [0, 2, 3, 5, 7, 9, 10] },
  aeolian: { label: 'Aeolian', intervals: [0, 2, 3, 5, 7, 8, 10] },
  lydian: { label: 'Lydian', intervals: [0, 2, 4, 6, 7, 9, 11] },
  wholeTone: { label: 'Whole Tone', intervals: [0, 2, 4, 6, 8, 10] },
  diminished: { label: 'Diminished', intervals: [0, 2, 3, 5, 6, 8, 9, 11] },
  chromatic: { label: 'Chromatic', intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
} as const;

export const FRIENDLY_SCALE_LABELS = {
  majorPentatonic: 'Bright',
  minorPentatonic: 'Soulful',
  dorian: 'Warm Glow',
  aeolian: 'Melancholy',
  lydian: 'Airy',
  wholeTone: 'Dreamlike',
  diminished: 'Tense',
  chromatic: 'Restless',
} as const;

export type RootNote = typeof NOTE_NAMES[number];
export type ScaleName = keyof typeof SCALE_PRESETS;
export type HarmonyMappingMode = 'orbit-index' | 'pulse-count' | 'radius' | 'color-hue';
export type TonePreset = 'original' | 'scale-quantized';
export const ORBIT_SOUND_PALETTES = [
  ['standard', 'Standard'], ['soft-pad', 'Soft Pad'], ['warm-pad', 'Warm Pad'],
  ['bell', 'Bell'], ['pluck', 'Pluck'], ['organ', 'Organ'], ['bass', 'Soft Bass'],
  ...ORBIT_DESIGNED_INSTRUMENTS,
] as const;
export type OrbitSoundPalette = typeof ORBIT_SOUND_PALETTES[number][0];
export function normalizeOrbitSoundPalette(value: unknown): OrbitSoundPalette {
  return ORBIT_SOUND_PALETTES.some(([id]) => id === value) ? value as OrbitSoundPalette : 'standard';
}
export function getOrbitReverbAmount(settings: Pick<HarmonySettings, 'soundPalette' | 'reverbAmount'>): number {
  if (typeof settings.reverbAmount === 'number' && Number.isFinite(settings.reverbAmount)) return Math.max(0, Math.min(1, settings.reverbAmount));
  return isOrbitDesignedInstrument(settings.soundPalette) ? 1 : 0;
}

export type OrbitNoteMotion = 'fixed' | 'ascending' | 'descending' | 'up-down' | 'arpeggio' | 'random';

export function getFriendlyScaleLabel(
  scaleName: ScaleName,
  options?: { includeTheory?: boolean },
) {
  const beginner = FRIENDLY_SCALE_LABELS[scaleName] ?? SCALE_PRESETS[scaleName].label;
  return options?.includeTheory === false
    ? beginner
    : `${beginner} (${SCALE_PRESETS[scaleName].label})`;
}

export interface HarmonySettings {
  soundPalette?: OrbitSoundPalette;
  noteMotion?: OrbitNoteMotion;
  pitchSpacing?: 'standard' | 'close' | 'wide';
  octaveShift?: number;
  arpeggioOctaves?: number;
  reverbAmount?: number; // shared by every Orbit layer
  tonePreset: TonePreset;
  rootNote: RootNote;
  scaleName: ScaleName;
  mappingMode: HarmonyMappingMode;
  manualOrbitRoles: boolean;
}

export interface ResonanceVoice {
  hitIndex?: number;
  volume?: number;
  reverbAmount?: number;
  soundEnabled?: boolean;
  orbitIndex: number;
  pulseCount: number;
  radius: number;
  color: string;
  harmonyDegree?: number;
  harmonyRegister?: -1 | 0 | 1;
}

export const DEFAULT_HARMONY_SETTINGS: HarmonySettings = {
  tonePreset: 'original',
  rootNote: 'C',
  scaleName: 'majorPentatonic',
  mappingMode: 'color-hue',
  manualOrbitRoles: false,
};

function getAudioContext(): AudioContext {
  if (audioCtx?.state === 'closed') {
    audioCtx = null;
    masterGain = null;
    outputLimiter = null;
    recordingDestination = null;
  }

  if (!audioCtx) {
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = MASTER_GAIN_CEILING;
    outputLimiter = audioCtx.createDynamicsCompressor();
    outputLimiter.threshold.value = -20;
    outputLimiter.knee.value = 24;
    outputLimiter.ratio.value = 12;
    outputLimiter.attack.value = 0.001;
    outputLimiter.release.value = 0.08;
    masterGain.connect(outputLimiter);
    outputLimiter.connect(audioCtx.destination);
    if (recordingDestination) {
      outputLimiter.connect(recordingDestination);
    }
  }
  if (audioCtx.state !== 'running' && audioCtx.state !== 'closed') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getMasterGain(): GainNode {
  getAudioContext();
  return masterGain!;
}

function colorToHue(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  if (max !== min) {
    const d = max - min;
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return h;
}

function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function originalColorFrequency(hex: string): number {
  const pentatonic = [
    261.63, 293.66, 329.63, 392.0, 440.0,
    523.25, 587.33, 659.25, 783.99, 880.0,
    1046.5, 1174.66, 1318.51, 1567.98, 1760.0,
  ];
  const idx = Math.floor(colorToHue(hex) * (pentatonic.length - 1));
  return pentatonic[Math.min(idx, pentatonic.length - 1)];
}

function quantizedFrequency(
  voice: ResonanceVoice,
  harmony: HarmonySettings,
): number {
  const scale = SCALE_PRESETS[harmony.scaleName];
  const rootSemitone = NOTE_NAMES.indexOf(harmony.rootNote);
  const baseMidi = 60 + rootSemitone;

  let degreeSource = 0;
  if (harmony.manualOrbitRoles && typeof voice.harmonyDegree === 'number') {
    const register = voice.harmonyRegister ?? 0;
    degreeSource = Math.max(0, voice.harmonyDegree) + register * scale.intervals.length;
  } else if (harmony.mappingMode === 'orbit-index') {
    degreeSource = voice.orbitIndex;
  } else if (harmony.mappingMode === 'pulse-count') {
    degreeSource = Math.max(0, voice.pulseCount - 2);
  } else if (harmony.mappingMode === 'radius') {
    degreeSource = Math.max(0, Math.round((voice.radius - 40) / 30));
  } else {
    degreeSource = Math.floor(colorToHue(voice.color) * scale.intervals.length * 3);
  }

  if (harmony.pitchSpacing === 'close') degreeSource = voice.orbitIndex % scale.intervals.length;
  if (harmony.pitchSpacing === 'wide') degreeSource = voice.orbitIndex * scale.intervals.length;
  const span = scale.intervals.length * Math.max(1, Math.min(3, Math.round(harmony.arpeggioOctaves ?? 1)));
  const hit = Math.max(0, Math.floor(voice.hitIndex ?? 0));
  const motion = harmony.noteMotion ?? 'fixed';
  if (motion === 'ascending') degreeSource += hit % span;
  if (motion === 'descending') degreeSource += span - 1 - hit % span;
  if (motion === 'up-down') {
    const phase = hit % Math.max(1, 2 * (span - 1));
    degreeSource += phase < span ? phase : 2 * (span - 1) - phase;
  }
  if (motion === 'arpeggio') degreeSource += (hit * 2) % span;
  if (motion === 'random') degreeSource += getNoteOrderOffset('random', hit, span);
  const degree = ((degreeSource % scale.intervals.length) + scale.intervals.length) % scale.intervals.length;
  const octave = Math.floor(degreeSource / scale.intervals.length);
  const midi = Math.min(96, baseMidi + octave * 12 + scale.intervals[degree]);
  return midiToFrequency(midi);
}

export function voiceToFrequency(
  voice: ResonanceVoice,
  harmony: HarmonySettings,
): number {
  const octave = Math.max(-2, Math.min(2, Math.round(harmony.octaveShift ?? 0)));
  const useScale = harmony.tonePreset !== 'original' || (harmony.noteMotion != null && harmony.noteMotion !== 'fixed') || (harmony.pitchSpacing != null && harmony.pitchSpacing !== 'standard');
  const frequency = useScale ? quantizedFrequency(voice, harmony) : originalColorFrequency(voice.color);
  return Math.max(20, Math.min(12000, frequency * 2 ** octave));
}

/**
 * Track trigger rate to determine audio mode.
 */
function updateTriggerRate(): number {
  const now = performance.now();
  if (triggerWindowStart <= 0) {
    triggerWindowStart = now;
  }
  triggerCount++;
  const elapsed = Math.max(1, now - triggerWindowStart);
  const instantaneousRate = (triggerCount / Math.max(100, elapsed)) * 1000;
  if (elapsed > 500) {
    currentTriggerRate = instantaneousRate;
    triggerCount = 0;
    triggerWindowStart = now;
  }
  return Math.max(currentTriggerRate, instantaneousRate);
}

function getTriggerRateGain(triggerRate: number): number {
  if (triggerRate >= EXTREME_TRIGGER_RATE) {
    return 0.08;
  }
  if (triggerRate >= VERY_DENSE_TRIGGER_RATE) {
    return 0.16;
  }
  if (triggerRate >= DENSE_TRIGGER_RATE) {
    return 0.34;
  }
  return 1;
}

function shouldDropDenseTrigger(triggerRate: number, voiceKey: number): boolean {
  const now = performance.now();
  const minGapMs =
    triggerRate >= EXTREME_TRIGGER_RATE
      ? 24
      : triggerRate >= VERY_DENSE_TRIGGER_RATE
        ? 14
        : triggerRate >= DENSE_TRIGGER_RATE
          ? 7
          : 0;

  const lastAudibleTriggerAt = lastAudibleTriggerByVoice.get(voiceKey) ?? 0;
  if (minGapMs <= 0 || now - lastAudibleTriggerAt >= minGapMs) {
    lastAudibleTriggerByVoice.set(voiceKey, now);
    return false;
  }

  return true;
}

/**
 * Play a resonance beep. Adapts based on speed:
 * - Normal (< 3x): Clean, short sine beep
 * - Fast (3x-6x): Shorter beep, reduced volume
 * - Very fast (> 6x): Sustained tone that fades, like a chord
 */
// Each destination owns its mixer graph, so export effects stay isolated from live audio.
const orbitMixGraphs = new WeakMap<AudioNode, {
  reverb: ConvolverNode | null;
  layers: Map<number, { input: GainNode; send: GainNode; presetInput?: GainNode; presetWet?: GainNode }>;
}>();
function getOrbitVoiceOutput(ctx: AudioContext, destination: AudioNode, voice: ResonanceVoice, designed = false): GainNode {
  let graph = orbitMixGraphs.get(destination);
  if (!graph) {
    graph = { reverb: null, layers: new Map() };
    orbitMixGraphs.set(destination, graph);
  }
  const volume = Number.isFinite(voice.volume) ? Math.max(0, Math.min(1, voice.volume!)) : 1;
  const reverbAmount = Number.isFinite(voice.reverbAmount) ? Math.max(0, Math.min(1, voice.reverbAmount!)) : 0;
  const externalReverb = designed ? 0 : reverbAmount;
  if (externalReverb > 0 && !graph.reverb) {
    const reverb = ctx.createConvolver();
    const length = Math.floor(ctx.sampleRate * 1.6);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
    }
    reverb.buffer = impulse;
    reverb.connect(destination);
    graph.reverb = reverb;
    graph.layers.forEach(layer => layer.send.connect(reverb));
  }
  let layer = graph.layers.get(voice.orbitIndex);
  if (!layer) {
    const input = ctx.createGain();
    const send = ctx.createGain();
    input.gain.value = voice.soundEnabled === false ? 0 : volume;
    send.gain.value = externalReverb * 0.65;
    input.connect(destination);
    input.connect(send);
    if (graph.reverb) send.connect(graph.reverb);
    layer = { input, send };
    graph.layers.set(voice.orbitIndex, layer);
  }
  if (designed && !layer.presetInput) {
    // Two buffered phase voices carry dry L/R and ambience L/R. Split once
    // per layer, keeping the same number of live sources as before.
    const presetInput = ctx.createGain();
    presetInput.channelCount = 4;
    presetInput.channelCountMode = 'explicit';
    presetInput.channelInterpretation = 'discrete';
    const splitter = ctx.createChannelSplitter(4);
    const dry = ctx.createChannelMerger(2);
    const wet = ctx.createChannelMerger(2);
    const presetWet = ctx.createGain();
    presetWet.gain.value = reverbAmount;
    presetInput.connect(splitter);
    splitter.connect(dry, 0, 0); splitter.connect(dry, 1, 1);
    splitter.connect(wet, 2, 0); splitter.connect(wet, 3, 1);
    dry.connect(layer.input);
    wet.connect(presetWet); presetWet.connect(layer.input);
    layer.presetInput = presetInput; layer.presetWet = presetWet;
  }
  layer.input.gain.setTargetAtTime(voice.soundEnabled === false ? 0 : volume, ctx.currentTime, 0.01);
  layer.send.gain.setTargetAtTime(externalReverb * 0.65, ctx.currentTime, 0.01);
  layer.presetWet?.gain.setTargetAtTime(designed ? reverbAmount : 0, ctx.currentTime, 0.01);
  return designed ? layer.presetInput! : layer.input;
}

export function updateOrbitAudioMix(orbits: EngineState['orbits'], reverbAmount = 0, soundPalette?: OrbitSoundPalette): void {
  if (!audioCtx || !masterGain) return;
  const designed = isOrbitDesignedInstrument(normalizeOrbitSoundPalette(soundPalette));
  orbits.forEach((orbit, orbitIndex) => getOrbitVoiceOutput(audioCtx!, masterGain!, { ...orbit, orbitIndex, reverbAmount }, designed));
}

/** Queue the full patch and report whether playback can start with its real voice. */
export function warmOrbitAudio(orbits: EngineState['orbits'], harmony: HarmonySettings, speed = 1): boolean {
  const palette = normalizeOrbitSoundPalette(harmony.soundPalette);
  if (!isOrbitDesignedInstrument(palette)) return true;
  const audibleOrbits = orbits.map((orbit, orbitIndex) => ({ ...orbit, orbitIndex }))
    .filter(orbit => orbit.soundEnabled !== false && orbit.volume !== 0);
  if (!audibleOrbits.length) return true;
  const context = getAudioContext();
  if (isOrbitInstrumentReady(context, palette)) return true;
  audibleOrbits.forEach(orbit => {
    requestOrbitInstrument(context, palette, voiceToFrequency({ ...orbit, hitIndex: 0 }, harmony), speed);
  });
  return muted || isOrbitInstrumentReady(context, palette);
}

function scheduleOrbitInstrument(ctx: AudioContext, destination: AudioNode, frequency: number,
  palette: OrbitSoundPalette | undefined, volume: number, atTime: number, speed: number, variation = 0, realtime = false): boolean {
  if (isOrbitDesignedInstrument(palette)) {
    scheduleDesignedOrbitInstrument(ctx, destination, palette, frequency, volume, atTime, speed, variation, realtime);
    return true;
  }
  if (!palette || palette === 'standard') return false;
  const presets: Record<Exclude<OrbitSoundPalette, 'standard' | typeof ORBIT_DESIGNED_INSTRUMENTS[number][0]>, { attack: number; duration: number; partials: Array<[OscillatorType, number, number, number]> }> = {
    'soft-pad': { attack: 0.09, duration: 1.1, partials: [['sine', 1, 0.6, -4], ['triangle', 1, 0.4, 4]] },
    'warm-pad': { attack: 0.06, duration: 0.9, partials: [['triangle', 1, 0.65, -3], ['sine', 0.5, 0.35, 3]] },
    bell: { attack: 0.003, duration: 0.9, partials: [['sine', 1, 0.75, 0], ['sine', 2.76, 0.25, 0]] },
    pluck: { attack: 0.003, duration: 0.22, partials: [['triangle', 1, 0.8, 0], ['sine', 2, 0.2, 0]] },
    organ: { attack: 0.015, duration: 0.45, partials: [['sine', 1, 0.6, 0], ['sine', 2, 0.25, 0], ['sine', 4, 0.15, 0]] },
    bass: { attack: 0.008, duration: 0.3, partials: [['sine', 0.5, 0.7, 0], ['triangle', 1, 0.3, 0]] },
  };
  const preset = presets[palette];
  if (!preset) return false;
  const compression = Math.max(1, speed / 2);
  const duration = Math.max(0.06, preset.duration / compression);
  const attack = Math.min(preset.attack, duration / 3);
  for (const [type, ratio, weight, detune] of preset.partials) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.min(12000, frequency * ratio), atTime);
    oscillator.detune.setValueAtTime(detune, atTime);
    gain.gain.setValueAtTime(0, atTime);
    gain.gain.linearRampToValueAtTime(volume * weight / Math.sqrt(compression), atTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, atTime + duration);
    gain.gain.linearRampToValueAtTime(0, atTime + duration + 0.012);
    oscillator.connect(gain); gain.connect(destination);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(atTime); oscillator.stop(atTime + duration + 0.02);
  }
  return true;
}

export function playResonanceBeep(
  voice: ResonanceVoice,
  harmony: HarmonySettings = DEFAULT_HARMONY_SETTINGS,
  volume: number = 0.15,
  speedMultiplier: number = 1.0,
): void {
  if (muted) {
    return;
  }
  try {
    const ctx = getAudioContext();
    const master = getOrbitVoiceOutput(ctx, getMasterGain(), { ...voice, reverbAmount: getOrbitReverbAmount(harmony) }, isOrbitDesignedInstrument(harmony.soundPalette));
    if (voice.soundEnabled === false || voice.volume === 0) return;
    // Give Web Audio a small scheduling cushion. Starting an oscillator at
    // currentTime can miss the beginning of its gain ramp on mobile devices,
    // producing a sharp discontinuity that sounds like a crackle.
    const now = ctx.currentTime + LIVE_TRIGGER_LOOKAHEAD_SECONDS;
    const freq = voiceToFrequency(voice, harmony);

    const triggerRate = updateTriggerRate();
    if (shouldDropDenseTrigger(triggerRate, voice.orbitIndex)) {
      return;
    }
    const safetyGain = getTriggerRateGain(triggerRate);
    const safeVolume = Math.min(volume, 0.12) * safetyGain;
    if (scheduleOrbitInstrument(ctx, master, freq, harmony.soundPalette, safeVolume, now, Math.max(speedMultiplier, triggerRate / 12), (voice.hitIndex ?? 0) + voice.orbitIndex * 4099, true)) return;

    // Very fast: sustained chord tone
    if (speedMultiplier > 6.0 || triggerRate >= VERY_DENSE_TRIGGER_RATE) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      const gain = ctx.createGain();
      const speedFactor = Math.max(speedMultiplier / 6, triggerRate / VERY_DENSE_TRIGGER_RATE, 1);
      const chordVol = Math.max(0.003, safeVolume * 0.3 / Math.sqrt(speedFactor));
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(chordVol, now + 0.01);
      // Long sustain, gentle release
      gain.gain.setValueAtTime(chordVol, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
      gain.gain.linearRampToValueAtTime(0, now + 0.415);

      osc.connect(gain);
      gain.connect(master);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
      osc.start(now);
      osc.stop(now + 0.42);
      return;
    }

    // Fast: shorter beep, reduced volume
    if (speedMultiplier > 3.0 || triggerRate >= DENSE_TRIGGER_RATE) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      const gain = ctx.createGain();
      const speedFactor = Math.max(speedMultiplier / 3, triggerRate / DENSE_TRIGGER_RATE, 1);
      const fastVol = safeVolume / speedFactor;
      const duration = Math.max(0.018, 0.08 / speedFactor);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(fastVol, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      gain.gain.linearRampToValueAtTime(0, now + duration + 0.006);

      osc.connect(gain);
      gain.connect(master);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
      osc.start(now);
      osc.stop(now + duration + 0.01);
      return;
    }

    // Normal: clean, crisp sine beep
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(safeVolume, now + STANDARD_NOTE_ATTACK_SECONDS);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + STANDARD_NOTE_RELEASE_SECONDS);
    gain.gain.linearRampToValueAtTime(0, now + STANDARD_NOTE_SILENCE_SECONDS);

    osc.connect(gain);
    gain.connect(master);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    // Silently fail if audio context is unavailable
  }
}

/**
 * Resume audio context (must be called from user gesture).
 */
export function resumeAudio(): void {
  getAudioContext();
}

export function getAudioRecordingStream(): MediaStream | null {
  const ctx = getAudioContext();
  if (typeof ctx.createMediaStreamDestination !== 'function') {
    return null;
  }

  if (!recordingDestination) {
    recordingDestination = ctx.createMediaStreamDestination();
    if (outputLimiter) {
      outputLimiter.connect(recordingDestination);
    }
  }

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  return recordingDestination.stream;
}

interface ExportAudioTarget {
  context: AudioContext;
  destination: AudioNode;
}

function scheduleResonanceBeep(
  voice: ResonanceVoice,
  harmony: HarmonySettings,
  volume: number,
  speedMultiplier: number,
  atTime: number,
  target: ExportAudioTarget,
): void {
  const ctx = target.context;
  const output = getOrbitVoiceOutput(ctx, target.destination, { ...voice, reverbAmount: getOrbitReverbAmount(harmony) }, isOrbitDesignedInstrument(harmony.soundPalette));
  if (voice.soundEnabled === false || voice.volume === 0) return;
  const freq = voiceToFrequency(voice, harmony);
  const safeVolume = Math.min(volume, 0.12);
  if (scheduleOrbitInstrument(ctx, output, freq, harmony.soundPalette, safeVolume, atTime, speedMultiplier, (voice.hitIndex ?? 0) + voice.orbitIndex * 4099)) return;

  if (speedMultiplier > 6.0) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, atTime);

    const gain = ctx.createGain();
    const speedFactor = Math.max(speedMultiplier / 6, 1);
    const chordVol = Math.max(0.003, safeVolume * 0.3 / Math.sqrt(speedFactor));
    gain.gain.setValueAtTime(0, atTime);
    gain.gain.linearRampToValueAtTime(chordVol, atTime + 0.01);
    gain.gain.setValueAtTime(chordVol, atTime + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, atTime + 0.4);
    gain.gain.linearRampToValueAtTime(0, atTime + 0.415);

    osc.connect(gain);
    gain.connect(output);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start(atTime);
    osc.stop(atTime + 0.42);
    return;
  }

  if (speedMultiplier > 3.0) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, atTime);

    const gain = ctx.createGain();
    const speedFactor = Math.max(speedMultiplier / 3, 1);
    const fastVol = safeVolume / speedFactor;
    const duration = Math.max(0.018, 0.08 / speedFactor);
    gain.gain.setValueAtTime(0, atTime);
    gain.gain.linearRampToValueAtTime(fastVol, atTime + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, atTime + duration);
    gain.gain.linearRampToValueAtTime(0, atTime + duration + 0.006);

    osc.connect(gain);
    gain.connect(output);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start(atTime);
    osc.stop(atTime + duration + 0.01);
    return;
  }

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, atTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, atTime);
  gain.gain.linearRampToValueAtTime(safeVolume, atTime + STANDARD_NOTE_ATTACK_SECONDS);
  gain.gain.exponentialRampToValueAtTime(0.0001, atTime + STANDARD_NOTE_RELEASE_SECONDS);
  gain.gain.linearRampToValueAtTime(0, atTime + STANDARD_NOTE_SILENCE_SECONDS);

  osc.connect(gain);
  gain.connect(output);
  osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  osc.start(atTime);
  osc.stop(atTime + 0.1);
}

export interface OrbitExportAudioRecording {
  stream: MediaStream;
  /** Returns signed playback seconds; negative during the still-frame preroll. */
  start: () => () => number;
  stop: () => void;
}

export async function prepareOrbitExportAudioRecording(
  state: EngineState,
  harmony: HarmonySettings,
  durationSeconds: number,
  prerollSeconds = 0,
  countMode?: OrbitCountMode,
  options: OrbitAudioExportOptions = {},
): Promise<OrbitExportAudioRecording | null> {
  const ctx = getAudioContext();
  if (typeof ctx.createMediaStreamDestination !== 'function') return null;
  if (ctx.state === 'suspended') await ctx.resume();
  const destination = ctx.createMediaStreamDestination();
  const soundPalette = normalizeOrbitSoundPalette(harmony.soundPalette);
  // New programs use the same gain and limiter for speakers and exports.
  // Leave the existing programs' export path intact.
  let exportOutput: AudioNode = destination;
  if (isOrbitDesignedInstrument(soundPalette)) {
    const gain = ctx.createGain();
    gain.gain.value = MASTER_GAIN_CEILING;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -20; limiter.knee.value = 24; limiter.ratio.value = 12;
    limiter.attack.value = 0.001; limiter.release.value = 0.08;
    gain.connect(limiter); limiter.connect(destination);
    exportOutput = gain;
  }
  const target = { context: ctx, destination: exportOutput };
  const plans = getOrbitAudioExportPlan(state, countMode, options);
  // Warm the shared mixer before setting the start clock.
  plans.forEach(({ orbit, orbitIndex }) => getOrbitVoiceOutput(ctx, exportOutput, { ...orbit, orbitIndex, reverbAmount: getOrbitReverbAmount(harmony) }, isOrbitDesignedInstrument(soundPalette)));
  const totalRate = plans.reduce((sum, plan) => sum + 1 / plan.secondsPerHit, 0);
  const instrumentSpeed = isOrbitDesignedInstrument(soundPalette) ? Math.max(state.speedMultiplier, totalRate / 12) : state.speedMultiplier;
  if (isOrbitDesignedInstrument(soundPalette)) {
    const palette = soundPalette;
    plans.forEach(({ orbit, orbitIndex }) => prepareOrbitInstrument(ctx, palette, voiceToFrequency({ ...orbit, orbitIndex, hitIndex: 0 }, harmony), instrumentSpeed));
  }
  let startTime: number | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  const audibleDuration = Math.max(0, durationSeconds - Math.max(0, prerollSeconds));
  // Match live audio's density ceiling without losing an entire orbit's voice.
  const minGap = totalRate >= EXTREME_TRIGGER_RATE ? 0.024
    : totalRate >= VERY_DENSE_TRIGGER_RATE ? 0.014 : totalRate >= DENSE_TRIGGER_RATE ? 0.007 : 0;
  const cursors = plans.map((plan) => ({ ...plan, nextHit: 0, stride: Math.max(1, Math.ceil(minGap / plan.secondsPerHit)) }));
  const scheduleWindow = (initial = false) => {
    if (startTime == null || stopped) return true;
    // Allocate the first moving second during the still-frame preroll, rather
    // than letting the first lookahead interval build it during playback.
    const until = Math.min(audibleDuration, initial ? 1 : ctx.currentTime + 1 - startTime);
    for (const cursor of cursors) {
      const { orbit, orbitIndex, secondsPerHit } = cursor;
      while (cursor.nextHit * secondsPerHit <= until + 1e-9) {
        const hitIndex = cursor.nextHit;
        const atTime = startTime + hitIndex * secondsPerHit;
        if (atTime >= ctx.currentTime) {
          scheduleResonanceBeep({
            orbitIndex, hitIndex, pulseCount: orbit.pulseCount, radius: orbit.radius, color: orbit.color,
            harmonyDegree: orbit.harmonyDegree, harmonyRegister: orbit.harmonyRegister,
            volume: orbit.volume, reverbAmount: orbit.reverbAmount, soundEnabled: orbit.soundEnabled,
          }, harmony, 0.12 * getTriggerRateGain(totalRate), instrumentSpeed, atTime, target);
        }
        cursor.nextHit += cursor.stride;
      }
    }
    return cursors.every((cursor) => cursor.nextHit * cursor.secondsPerHit > audibleDuration + 1e-9);
  };
  return {
    stream: destination.stream,
    start: () => {
      if (startTime == null && !stopped) {
        // Called by MediaRecorder.onstart, after encoder startup and preflight.
        startTime = ctx.currentTime + Math.max(0, prerollSeconds);
        if (plans.length && !scheduleWindow(true)) {
          const deadline = performance.now() + Math.max(0, durationSeconds) * 1000 + 2000;
          timer = setInterval(() => {
            if (ctx.state === 'closed' || performance.now() > deadline || scheduleWindow()) clearInterval(timer);
          }, 100);
          (timer as unknown as { unref?: () => void }).unref?.();
        }
      }
      const origin = startTime ?? ctx.currentTime;
      return () => ctx.currentTime - origin;
    },
    stop: () => {
      stopped = true;
      clearInterval(timer);
      destination.stream.getTracks().forEach(track => track.stop());
      exportOutput.disconnect();
    },
  };
}

export function toggleAudioMute(): boolean {
  muted = !muted;
  return muted;
}

export function getAudioMuted(): boolean {
  return muted;
}

/**
 * Stop all audio and reset.
 */
export function stopAllAudio(): void {
  if (audioCtx) {
    releaseOrbitInstrumentContext(audioCtx);
    audioCtx.close().catch(() => {});
    audioCtx = null;
    masterGain = null;
    outputLimiter = null;
    recordingDestination = null;
  }
  triggerCount = 0;
  triggerWindowStart = 0;
  currentTriggerRate = 0;
  lastAudibleTriggerByVoice.clear();
}

export function createOrbitExportAudioStream(
  state: EngineState,
  harmony: HarmonySettings,
  durationSeconds: number,
  prerollSeconds = 0,
  countMode?: OrbitCountMode,
  options: OrbitAudioExportOptions = {},
): MediaStream | null {
  const ctx = getAudioContext();
  if (typeof ctx.createMediaStreamDestination !== 'function') return null;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  const destination = ctx.createMediaStreamDestination();
  const soundPalette = normalizeOrbitSoundPalette(harmony.soundPalette);
  // New programs use the same gain and limiter for speakers and exports.
  // Leave the existing programs' export path intact.
  let exportOutput: AudioNode = destination;
  if (isOrbitDesignedInstrument(soundPalette)) {
    const gain = ctx.createGain();
    gain.gain.value = MASTER_GAIN_CEILING;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -20; limiter.knee.value = 24; limiter.ratio.value = 12;
    limiter.attack.value = 0.001; limiter.release.value = 0.08;
    gain.connect(limiter); limiter.connect(destination);
    exportOutput = gain;
  }
  const target = { context: ctx, destination: exportOutput };
  const plans = getOrbitAudioExportPlan(state, countMode, options);
  // Warm the shared mixer before setting the start clock.
  plans.forEach(({ orbit, orbitIndex }) => getOrbitVoiceOutput(ctx, exportOutput, { ...orbit, orbitIndex, reverbAmount: getOrbitReverbAmount(harmony) }, isOrbitDesignedInstrument(soundPalette)));
  const totalRate = plans.reduce((sum, plan) => sum + 1 / plan.secondsPerHit, 0);
  const instrumentSpeed = isOrbitDesignedInstrument(soundPalette) ? Math.max(state.speedMultiplier, totalRate / 12) : state.speedMultiplier;
  if (isOrbitDesignedInstrument(soundPalette)) {
    const palette = soundPalette;
    plans.forEach(({ orbit, orbitIndex }) => prepareOrbitInstrument(ctx, palette, voiceToFrequency({ ...orbit, orbitIndex, hitIndex: 0 }, harmony), instrumentSpeed));
  }
  const startTime = ctx.currentTime + 0.12 + Math.max(0, prerollSeconds);
  const audibleDuration = Math.max(0, durationSeconds - Math.max(0, prerollSeconds));
  // Match live audio's density ceiling without losing an entire orbit's voice.
  const minGap = totalRate >= EXTREME_TRIGGER_RATE ? 0.024
    : totalRate >= VERY_DENSE_TRIGGER_RATE ? 0.014 : totalRate >= DENSE_TRIGGER_RATE ? 0.007 : 0;
  for (const {orbit,orbitIndex,secondsPerHit} of plans) {
    const stride=Math.max(1,Math.ceil(minGap/secondsPerHit));
    for(let hitIndex=0;hitIndex*secondsPerHit<audibleDuration;hitIndex+=stride) {
      scheduleResonanceBeep({
        orbitIndex,hitIndex,pulseCount:orbit.pulseCount,radius:orbit.radius,color:orbit.color,
        harmonyDegree:orbit.harmonyDegree,harmonyRegister:orbit.harmonyRegister,
        volume:orbit.volume,reverbAmount:orbit.reverbAmount,soundEnabled:orbit.soundEnabled,
      },harmony,0.12*getTriggerRateGain(totalRate),instrumentSpeed,startTime+hitIndex*secondsPerHit,target);
    }
  }
  return destination.stream;
}
