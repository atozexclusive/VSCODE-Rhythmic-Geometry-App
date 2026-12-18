import { composeGuitarOffset, GuitarString, loadGuitar, type LowGuitar } from './lowGuitar';
import { modulationTickSamples } from './modulationTick';
import type { ModulationExportSequence } from './modulationSequenceExport';
import { morphSequenceEvents } from './morphSequence';
import { modulationSubdivisionEvents, modulationClickEvents, type ModulationPulseRole } from './riffModulation';
import { transformedRiffEvents } from './riffTransformTiming';
import { NOTE_NAMES, SCALE_PRESETS } from './audioEngine';
import {
  getInnerClockRiffProgress,
  getInnerClockPickupSteps,
  type CanvasDisplaySettings,
} from './canvasDisplayThemes';
import {
  getEffectiveRiffStepStateAtReferenceStep,
  getVisibleRiffPhraseAtReferenceStep,
  getReferenceStepsPerBar,
  getReferenceStepsPerSecond,
  getResetStepCount,
  getRiffSequenceStateAtReferenceStep,
  getRiffVoiceEventsForCell,
  isRiffVoiceEventAtStep,
  isBackbeatStep,
  isForcedResetAtReferenceStep,
  isReferenceBeatStart,
  type RiffCycleSoundSettings,
  type RiffCycleStudy,
  type RiffVoiceInstrument,
  type RiffSequenceCellLabel,
} from './riffCycleStudy';

/** Bar-based backing parts do not belong to the unmetered Modulate pulse pair. */
export function getRiffPlaybackVoiceEvents(study: RiffCycleStudy, cellLabel?: RiffSequenceCellLabel | null) {
  const events = study.modulation ? [] : getRiffVoiceEventsForCell(study, cellLabel);
  return study.lowGuitar ? events.filter(event => event.instrument !== 'guitar') : events;
}

let audioContext: AudioContext | null = null;
let recordingDestination: MediaStreamAudioDestinationNode | null = null;

type FilterType = 'lowpass' | 'highpass' | 'bandpass';

interface VoiceOptions {
  type: OscillatorType;
  frequency: number;
  gain: number;
  attack: number;
  release: number;
  filterFrequency: number;
  filterType?: FilterType;
  filterQ?: number;
  sweepTo?: number;
  atTime?: number;
}

interface VoiceTarget {
  context: AudioContext;
  destination?: AudioNode;
  outputToSpeakers: boolean;
  reverbAmount?: number;
}

const modulationTickCache = new WeakMap<AudioContext, AudioBuffer>();
const reverbImpulseCache = new WeakMap<AudioContext, AudioBuffer>();
const reverbBusCache = new WeakMap<AudioContext, WeakMap<AudioNode, ConvolverNode>>();

function getReverbImpulse(context: AudioContext): AudioBuffer {
  const cached = reverbImpulseCache.get(context);
  if (cached) return cached;
  const frameCount = Math.floor(context.sampleRate * 1.8);
  const impulse = context.createBuffer(2, frameCount, context.sampleRate);
  for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let index = 0; index < frameCount; index += 1) {
      data[index] = (Math.random() * 2 - 1) * Math.pow(1 - index / frameCount, 2.8);
    }
  }
  reverbImpulseCache.set(context, impulse);
  return impulse;
}

function getReverbBus(context: AudioContext, output: AudioNode): ConvolverNode {
  let contextBuses = reverbBusCache.get(context);
  if (!contextBuses) {
    contextBuses = new WeakMap<AudioNode, ConvolverNode>();
    reverbBusCache.set(context, contextBuses);
  }

  const existing = contextBuses.get(output);
  if (existing) return existing;

  const convolver = context.createConvolver();
  convolver.buffer = getReverbImpulse(context);
  convolver.connect(output);
  contextBuses.set(output, convolver);
  return convolver;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const AudioContextCtor =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioContextCtor) {
    return null;
  }

  if (audioContext?.state === 'closed') {
    audioContext = null;
    recordingDestination = null;
  }

  if (!audioContext) {
    audioContext = new AudioContextCtor();
  }

  return audioContext;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function mapRegisterMultiplier(register: RiffCycleSoundSettings['register']): number {
  if (register === 'mid-low') {
    return 1.16;
  }
  if (register === 'wide') {
    return 1.34;
  }
  return 1;
}

function mapRiffPitch(
  baseFrequency: number,
  sound: RiffCycleSoundSettings,
  phraseIndex: number,
  accented: boolean,
): number {
  const octaveMultiplier = 2 ** (sound.octaveShift ?? 0);
  if (sound.pitchMode === 'free') {
    return clamp(baseFrequency * mapRegisterMultiplier(sound.register) * octaveMultiplier, 40, 3200);
  }

  const scale = SCALE_PRESETS[sound.scaleName];
  const rootSemitone = NOTE_NAMES.indexOf(sound.rootNote);
  const registerBaseMidi =
    sound.register === 'wide' ? 48 : sound.register === 'mid-low' ? 43 : 36;
  const accentShift =
    accented ? (sound.accentPush === 'strong' ? 2 : 1) : 0;
  const noteIndex = Math.max(0, phraseIndex) + accentShift;
  const scaleLength = Math.max(1, scale.intervals.length);
  let degreeSource = noteIndex;
  if (sound.noteOrder === 'descending') {
    degreeSource = Math.floor(noteIndex / scaleLength) * scaleLength + (scaleLength - 1 - (noteIndex % scaleLength));
  } else if (sound.noteOrder === 'up-down') {
    const span = Math.max(1, scaleLength * 2 - 2);
    const position = noteIndex % span;
    degreeSource = position < scaleLength ? position : span - position;
  } else if (sound.noteOrder === 'arpeggio') {
    const chordWalk = [0, 2, 4, 2];
    degreeSource = chordWalk[noteIndex % chordWalk.length] % scaleLength;
  } else if (sound.noteOrder === 'random') {
    degreeSource = ((noteIndex * 1103515245 + 12345) >>> 16) % scaleLength;
  }
  const degree = degreeSource % scale.intervals.length;
  const octave = Math.floor(degreeSource / scale.intervals.length);
  const midi = clamp(registerBaseMidi + rootSemitone + scale.intervals[degree] + octave * 12 + (sound.octaveShift ?? 0) * 12, 20, 96);
  return midiToFrequency(midi);
}

function withVoice(options: VoiceOptions, target?: VoiceTarget): void {
  const context = target?.context ?? getAudioContext();
  if (!context) {
    return;
  }

  const now = options.atTime ?? context.currentTime;
  const oscillator = context.createOscillator();
  const gainNode = context.createGain();
  const filter = context.createBiquadFilter();

  oscillator.type = options.type;
  oscillator.frequency.setValueAtTime(options.frequency, now);
  if (options.sweepTo != null) {
    oscillator.frequency.exponentialRampToValueAtTime(
      Math.max(1, options.sweepTo),
      now + Math.max(0.01, options.release * 0.7),
    );
  }
  filter.type = options.filterType ?? 'lowpass';
  filter.frequency.setValueAtTime(options.filterFrequency, now);
  filter.Q.setValueAtTime(options.filterQ ?? 0.55, now);

  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.exponentialRampToValueAtTime(options.gain, now + options.attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + options.release);

  oscillator.connect(filter);
  filter.connect(gainNode);
  const outputs = new Set<AudioNode>();
  if (target?.outputToSpeakers ?? true) outputs.add(context.destination);
  if (target?.destination) outputs.add(target.destination);
  if (recordingDestination) outputs.add(recordingDestination);
  outputs.forEach((output) => gainNode.connect(output));

  const reverbAmount = clamp(target?.reverbAmount ?? 0, 0, 1);
  const reverbSends: GainNode[] = [];
  if (reverbAmount > 0.001) {
    outputs.forEach((output) => {
      const send = context.createGain();
      send.gain.setValueAtTime(reverbAmount * 0.5, now);
      gainNode.connect(send);
      send.connect(getReverbBus(context, output));
      reverbSends.push(send);
    });
  }
  oscillator.onended = () => {
    oscillator.disconnect();
    filter.disconnect();
    gainNode.disconnect();
    reverbSends.forEach((send) => send.disconnect());
  };
  oscillator.start(now);
  oscillator.stop(now + options.release + 0.06);
}

function connectInstrumentOutput(node: AudioNode, context: AudioContext, target?: VoiceTarget): void {
  if (target?.outputToSpeakers ?? true) node.connect(context.destination);
  if (target?.destination) node.connect(target.destination);
  if (recordingDestination) node.connect(recordingDestination);
}

function triggerNoiseInstrument(
  context: AudioContext,
  atTime: number,
  duration: number,
  gain: number,
  filterType: BiquadFilterType,
  filterFrequency: number,
  filterQ: number,
  target?: VoiceTarget,
): void {
  const frameCount = Math.max(1, Math.ceil(context.sampleRate * duration));
  const buffer = context.createBuffer(1, frameCount, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < frameCount; index += 1) {
    const envelope = Math.pow(1 - index / frameCount, 2.2);
    samples[index] = (Math.random() * 2 - 1) * envelope;
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gainNode = context.createGain();
  source.buffer = buffer;
  filter.type = filterType;
  filter.frequency.setValueAtTime(filterFrequency, atTime);
  filter.Q.setValueAtTime(filterQ, atTime);
  gainNode.gain.setValueAtTime(Math.max(0.0001, gain), atTime);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, atTime + duration);
  source.connect(filter);
  filter.connect(gainNode);
  connectInstrumentOutput(gainNode, context, target);
  source.start(atTime);
  source.stop(atTime + duration + 0.02);
}

export function triggerRiffVoiceInstrument(
  instrument: RiffVoiceInstrument,
  phraseIndex = 0,
  atTime?: number,
  target?: VoiceTarget,
  midiNote?: number,
): void {
  const context = target?.context ?? getAudioContext();
  if (!context) return;
  const now = atTime ?? context.currentTime;

  if (instrument === 'kick') {
    withVoice({ type: 'sine', frequency: 145, sweepTo: 44, gain: 0.18, attack: 0.001, release: 0.24, filterFrequency: 420, atTime: now }, target);
    return;
  }
  if (instrument === 'tom') {
    withVoice({ type: 'sine', frequency: 190, sweepTo: 92, gain: 0.13, attack: 0.002, release: 0.22, filterFrequency: 720, atTime: now }, target);
    return;
  }
  if (instrument === 'snare') {
    triggerNoiseInstrument(context, now, 0.16, 0.115, 'bandpass', 1850, 0.7, target);
    withVoice({ type: 'triangle', frequency: 205, sweepTo: 132, gain: 0.045, attack: 0.001, release: 0.1, filterFrequency: 620, atTime: now }, target);
    return;
  }
  if (instrument === 'cymbal') {
    triggerNoiseInstrument(context, now, 0.46, 0.075, 'highpass', 5200, 0.45, target);
    [1, 1.342, 1.731].forEach((ratio, index) => {
      withVoice({ type: 'square', frequency: 3260 * ratio, gain: 0.012 - index * 0.002, attack: 0.001, release: 0.28 + index * 0.05, filterFrequency: 7600, filterType: 'highpass', atTime: now }, target);
    });
    return;
  }

  const guitarMidi = midiNote ?? 52 + (Math.max(0, phraseIndex) % 8);
  const guitarFrequency = midiToFrequency(guitarMidi);
  withVoice({ type: 'sawtooth', frequency: guitarFrequency, gain: 0.075, attack: 0.002, release: 0.32, filterFrequency: 1450, filterQ: 1.1, sweepTo: guitarFrequency * 0.985, atTime: now }, target);
  withVoice({ type: 'triangle', frequency: guitarFrequency * 2, gain: 0.025, attack: 0.001, release: 0.2, filterFrequency: 2400, filterType: 'bandpass', atTime: now }, target);
}

function triggerArchitecturalRiff(
  frequency: number,
  gain: number,
  accented: boolean,
  accentPush: RiffCycleSoundSettings['accentPush'],
  atTime?: number,
  target?: VoiceTarget,
): void {
  withVoice({
    type: accented ? 'sawtooth' : 'triangle',
    frequency,
    gain: clamp(gain + (accented ? 0.035 : 0), 0.02, 0.24),
    attack: 0.004,
    release: accented ? 0.13 : 0.095,
    filterFrequency: accented ? 1020 : 720,
    atTime,
  }, target);

  if (accented) {
    withVoice({
      type: 'square',
      frequency: clamp(frequency * (accentPush === 'strong' ? 2.5 : 2.2), 180, 2200),
      gain: clamp(gain * (accentPush === 'strong' ? 0.52 : 0.42), 0.018, 0.09),
      attack: 0.0015,
      release: accentPush === 'strong' ? 0.055 : 0.045,
      filterFrequency: 1800,
      filterType: 'highpass',
      filterQ: 0.8,
      atTime,
    }, target);
  }
}

function triggerPaletteRiff(
  palette: RiffCycleSoundSettings['palette'],
  frequency: number,
  gain: number,
  accented: boolean,
  accentPush: RiffCycleSoundSettings['accentPush'],
  atTime?: number,
  target?: VoiceTarget,
): void {
  if (palette === 'architectural') {
    triggerArchitecturalRiff(frequency, gain, accented, accentPush, atTime, target);
    return;
  }

  if (palette === 'deep-architectural') {
    withVoice({
      type: accented ? 'sawtooth' : 'triangle',
      frequency: frequency * 0.92,
      gain: clamp(gain + (accented ? 0.04 : 0.015), 0.025, 0.26),
      attack: 0.003,
      release: accented ? 0.14 : 0.11,
      filterFrequency: accented ? 880 : 560,
      atTime,
    }, target);
    withVoice({
      type: 'sine',
      frequency: clamp(frequency * 0.49, 42, 240),
      gain: clamp(gain * 0.32, 0.012, 0.05),
      attack: 0.004,
      release: accented ? 0.16 : 0.12,
      filterFrequency: 320,
      atTime,
    }, target);
    return;
  }

  // Keep the stored palette ID so existing scenes use the replacement sound.
  if (palette === 'muted-djent') {
    const accentGain = accented ? (accentPush === 'strong' ? 1.3 : 1.18) : 1;
    withVoice({
      type: 'triangle',
      frequency,
      gain: clamp(gain * 0.95 * accentGain, 0.018, 0.22),
      attack: 0.004,
      release: accented ? 0.14 : 0.105,
      filterFrequency: accented ? 1600 : 1100,
      filterQ: 0.55,
      atTime,
    }, target);
    withVoice({
      type: 'sine',
      frequency: frequency * 2,
      gain: clamp(gain * (accented ? 0.22 : 0.12), 0.002, 0.04),
      attack: 0.003,
      release: accented ? 0.075 : 0.055,
      filterFrequency: 2200,
      filterQ: 0.5,
      atTime,
    }, target);
    return;
  }

  if (palette === 'dry-synth') {
    withVoice({
      type: accented ? 'sawtooth' : 'square',
      frequency: frequency * 1.05,
      gain: clamp(gain + (accented ? 0.03 : 0.012), 0.02, 0.22),
      attack: 0.003,
      release: accented ? 0.11 : 0.08,
      filterFrequency: accented ? 1300 : 980,
      filterQ: 0.72,
      atTime,
    }, target);
    return;
  }

  if (palette === 'metal-tick') {
    const accentGain = accented ? (accentPush === 'strong' ? 1.3 : 1.18) : 1;
    withVoice({
      type: 'sine',
      frequency,
      gain: clamp(gain * 1.1 * accentGain, 0.018, 0.22),
      attack: 0.003,
      release: accented ? 0.21 : 0.16,
      filterFrequency: 2800,
      filterQ: 0.5,
      atTime,
    }, target);
    withVoice({
      type: 'sine',
      frequency: frequency * 4,
      gain: clamp(gain * (accented ? 0.24 : 0.16), 0.002, 0.04),
      attack: 0.002,
      release: accented ? 0.07 : 0.05,
      filterFrequency: 3200,
      filterQ: 0.5,
      atTime,
    }, target);
    return;
  }

  withVoice({
    type: accented ? 'triangle' : 'sine',
    frequency: frequency * 0.82,
    gain: clamp(gain + (accented ? 0.035 : 0.02), 0.025, 0.24),
    attack: 0.004,
    release: accented ? 0.16 : 0.12,
    filterFrequency: accented ? 640 : 420,
    atTime,
  }, target);
}

function triggerReferencePalette(sound: RiffCycleSoundSettings, gain = 0.055, atTime?: number, target?: VoiceTarget): void {
  if (sound.palette === 'metal-tick' || sound.palette === 'muted-djent') {
    withVoice({
      type: 'sine',
      frequency: sound.palette === 'metal-tick' ? 1040 : 880,
      gain: clamp(gain * 0.91, 0, 0.2),
      attack: 0.0015,
      release: 0.035,
      filterFrequency: 2200,
      filterQ: 0.5,
      atTime,
    }, target);
    return;
  }

  if (sound.palette === 'low-pulse' || sound.palette === 'deep-architectural') {
    withVoice({
      type: 'square',
      frequency: 1440,
      gain: clamp(gain * 0.91, 0, 0.2),
      attack: 0.002,
      release: 0.05,
      filterFrequency: 2200,
      atTime,
    }, target);
    return;
  }

  triggerReferencePulse(undefined, gain, atTime, target);
}

function triggerBackbeatPalette(sound: RiffCycleSoundSettings, gain = 0.11, atTime?: number, target?: VoiceTarget): void {
  if (sound.palette === 'muted-djent') {
    withVoice({
      type: 'triangle',
      frequency: 660,
      gain: clamp(gain * 0.86, 0, 0.24),
      attack: 0.0015,
      release: 0.09,
      filterFrequency: 1400,
      filterQ: 0.5,
      atTime,
    }, target);
    return;
  }

  if (sound.palette === 'metal-tick') {
    withVoice({
      type: 'sine',
      frequency: 780,
      gain: clamp(gain * 0.91, 0, 0.24),
      attack: 0.0015,
      release: 0.075,
      filterFrequency: 1800,
      filterQ: 0.5,
      atTime,
    }, target);
    return;
  }

  if (sound.palette === 'low-pulse') {
    withVoice({
      type: 'triangle',
      frequency: 620,
      gain: clamp(gain * 0.91, 0, 0.24),
      attack: 0.002,
      release: 0.13,
      filterFrequency: 1200,
      atTime,
    }, target);
    return;
  }

  triggerBackbeatAccent(undefined, gain, atTime, target);
}

let liveString: GuitarString | undefined;
let liveContext: AudioContext | undefined;

export async function prepareLowGuitar() {
  const context = getAudioContext();
  if (!context) throw new Error('Guitar audio unavailable');
  await loadGuitar(context);
}

export function guitarSettingsAtStep(study: RiffCycleStudy, settings: LowGuitar, step: number, index: number): LowGuitar {
  if (settings.articulation !== 'compose') return settings;
  const offset = composeGuitarOffset(getVisibleRiffPhraseAtReferenceStep(study, step), index, step);
  return { tuning: settings.tuning + offset, articulation: 'auto' };
}

export function playLowGuitar(settings: LowGuitar, accent: boolean, gain: number) {
  const context = getAudioContext();
  if (!context) return;
  if (!liveString || liveContext !== context) {
    liveContext = context;
    liveString = new GuitarString(context, context.destination);
  }
  liveString.hit(settings, accent, gain);
}

export function silenceLowGuitar() {
  liveString?.stop();
}

export function resumeRiffCycleAudio(): void {
  const context = getAudioContext();
  if (context && context.state !== 'running' && context.state !== 'closed') {
    void context.resume().catch(() => {});
  }
}

export function getRiffCycleAudioRecordingStream(): MediaStream | null {
  const context = getAudioContext();
  if (!context || typeof context.createMediaStreamDestination !== 'function') {
    return null;
  }

  if (!recordingDestination) {
    recordingDestination = context.createMediaStreamDestination();
  }

  if (context.state === 'suspended') {
    void context.resume().catch(() => {});
  }

  return recordingDestination.stream;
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

function getFreeResolutionStepCount(study: RiffCycleStudy): number {
  const phraseSteps = Math.max(1, Math.round(study.riff.stepCount || 1));
  const stepsPerBar = Math.max(1, getReferenceStepsPerBar(study.reference));
  return Math.max(1, phraseSteps / gcd(phraseSteps, stepsPerBar)) * stepsPerBar;
}

function isFreeResolutionAtReferenceStep(study: RiffCycleStudy, referenceStep: number): boolean {
  if (getResetStepCount(study) != null || referenceStep <= 0) {
    return false;
  }
  return referenceStep % getFreeResolutionStepCount(study) === 0;
}

function isExportBarMarkerCueStep(study: RiffCycleStudy, referenceStep: number): boolean {
  const markerInterval = study.barMarkerInterval ?? 'none';
  if (markerInterval === 'none') {
    return false;
  }

  if (markerInterval === 'pattern') {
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
  const barIndex = Math.floor(referenceStep / stepsPerBar);
  return barIndex % markerInterval === 0;
}

export function createRiffCycleExportAudioStream(
  study: RiffCycleStudy,
  durationSeconds: number,
  prerollSeconds = 0,
  displaySettings?: CanvasDisplaySettings,
  modulationSequence?: ModulationExportSequence | null,
): MediaStream | null {
  const context = getAudioContext();
  if (!context || typeof context.createMediaStreamDestination !== 'function') {
    return null;
  }

  if (context.state === 'suspended') {
    void context.resume().catch(() => {});
  }

  const destination = context.createMediaStreamDestination();
  const target: VoiceTarget = {
    context,
    destination,
    outputToSpeakers: false,
  };
  const scheduleStartTime = context.currentTime + 0.12 + Math.max(0, prerollSeconds);
  const stepsPerSecond = getReferenceStepsPerSecond(study.morph ? { ...study.morph.reference, bpm: study.reference.bpm, clockScale: study.reference.clockScale } : study.reference);
  const totalSteps = Math.ceil(Math.max(0, durationSeconds - Math.max(0, prerollSeconds)) * stepsPerSecond) + 1;

  if (modulationSequence) {
    modulationSequence.stages.forEach((stage,index)=>{
      const after = modulationSequence.boundaries[index] - 1e-6;
      const through = modulationSequence.boundaries[index+1] - 1e-6;
      const at = (time:number) => scheduleStartTime + time/modulationSequence.rate;
      if (!stage.soundEnabled) return;
      if (!stage.modulation?.hideRiff && stage.riff.soundEnabled) {
        for (const event of transformedRiffEvents(stage,after,through)) {
          triggerRiffPulse({frequency:stage.riff.pitchHz,gain:stage.riff.gain,accented:event.accented,phraseIndex:event.index,sound:stage.soundSettings,atTime:at(event.time),target});
        }
      }
      for (const time of modulationSubdivisionEvents(stage,after,through)) triggerSubdivisionPulse(stage.soundSettings,stage.subdivisionGain,at(time),target);
      for (const event of modulationClickEvents(stage,after,through)) triggerModulationPulse(event.voice,stage.referenceGain*event.gain,at(event.time),target,stage.soundSettings);
    });
    return destination.stream;
  }

  const guitar = study.lowGuitar && !study.morph && !study.modulation
    ? new GuitarString(context, destination) : undefined;
  for (let referenceStep = 0; referenceStep <= totalSteps; referenceStep += 1) {
    const atTime = scheduleStartTime + referenceStep / stepsPerSecond;
    if (!study.modulation && study.soundEnabled && study.referenceSoundEnabled && study.referenceGain > 0 && isReferenceBeatStart(study, referenceStep)) {
      triggerReferencePulse(study.soundSettings, study.referenceGain, atTime, target);
    }
    if (!study.modulation && study.soundEnabled && study.backbeatSoundEnabled && study.referenceGain > 0 && isBackbeatStep(study, referenceStep)) {
      triggerBackbeatAccent(study.soundSettings, study.referenceGain * 2, atTime, target);
    }
    if (
      study.soundEnabled &&
      !study.modulation && study.subdivisionSoundEnabled &&
      study.subdivisionGain > 0 &&
      study.pulseLayerEnabled &&
      (study.pulseLayerSteps?.[
        ((referenceStep % getReferenceStepsPerBar(study.reference)) +
          getReferenceStepsPerBar(study.reference)) %
          getReferenceStepsPerBar(study.reference)
      ] ?? true)
    ) {
      triggerSubdivisionPulse(study.soundSettings, study.subdivisionGain, atTime, target);
    }
    if (
      study.soundEnabled &&
      !study.modulation && study.showAlignmentMarkers &&
      isExportBarMarkerCueStep(study, referenceStep)
    ) {
      triggerBarMarkerCue(study.soundSettings, atTime, target);
    }

    const riffReferenceStep = Math.floor(getInnerClockRiffProgress(displaySettings, referenceStep, getReferenceStepsPerBar(study.reference)));
    const pickupActive = referenceStep < getInnerClockPickupSteps(displaySettings, getReferenceStepsPerBar(study.reference));
    const riffStepState = getEffectiveRiffStepStateAtReferenceStep(study, riffReferenceStep);
    const innerClockAudioEnabled = !pickupActive;
    if (!study.morph && !study.modulation && innerClockAudioEnabled && study.soundEnabled && study.riff.soundEnabled && riffStepState.active) {
      if (guitar && study.lowGuitar) guitar.hit(guitarSettingsAtStep(study, study.lowGuitar, riffReferenceStep, riffStepState.phraseIndex), riffStepState.accented, study.riff.gain, atTime);
      else triggerRiffPulse({
        frequency: study.riff.pitchHz,
        gain: study.riff.gain,
        accented: riffStepState.accented,
        phraseIndex: riffStepState.phraseIndex,
        sound: study.soundSettings,
        atTime,
        target,
      });
    }

    const activeCellLabel = getRiffSequenceStateAtReferenceStep(study, riffReferenceStep)?.cell.label;
    if (!study.morph && innerClockAudioEnabled) getRiffPlaybackVoiceEvents(study, activeCellLabel).forEach((event) => {
      const shouldPlay = isRiffVoiceEventAtStep(study, event, riffReferenceStep);
      if (study.soundEnabled && shouldPlay) {
        triggerRiffVoiceInstrument(event.instrument, riffStepState.phraseIndex, atTime, target, event.midiNote);
      }
    });

    if (
      study.soundEnabled &&
      !study.morph && !study.modulation && !pickupActive &&
      (isForcedResetAtReferenceStep(study, riffReferenceStep) ||
        isFreeResolutionAtReferenceStep(study, riffReferenceStep))
    ) {
      triggerResetCue(study.soundSettings, atTime, target);
    }
  }

  guitar?.stop(scheduleStartTime + (totalSteps + 1) / stepsPerSecond);
  if ((study.morph || study.modulation) && study.soundEnabled && !study.modulation?.hideRiff && study.riff.soundEnabled) {
    const events = morphSequenceEvents(study, totalSteps);
    for (const event of events) {
      triggerRiffPulse({ frequency: study.riff.pitchHz, gain: study.riff.gain, accented: event.accented, phraseIndex: event.index, sound: study.soundSettings, atTime: scheduleStartTime + event.time / stepsPerSecond, target });
    }
  }
  if (study.soundEnabled) {
    for (const time of modulationSubdivisionEvents(study,-1e-6,totalSteps)) {
      triggerSubdivisionPulse(study.soundSettings,study.subdivisionGain,scheduleStartTime+time/stepsPerSecond,target);
    }
    for (const event of modulationClickEvents(study, -1e-6, totalSteps)) {
      triggerModulationPulse(event.voice, study.referenceGain * event.gain, scheduleStartTime + event.time / stepsPerSecond, target, study.soundSettings);
    }
  }
  return destination.stream;
}

export function triggerReferencePulse(sound?: RiffCycleSoundSettings, gain = 0.055, atTime?: number, target?: VoiceTarget): void {
  if (gain <= 0) {
    return;
  }
  const context = target?.context ?? getAudioContext();
  const voiceTarget = sound && context
    ? { ...target, context, outputToSpeakers: target?.outputToSpeakers ?? true, reverbAmount: sound.referenceReverbAmount ?? 0 }
    : target;
  if (sound && sound.palette !== 'architectural') {
    triggerReferencePalette(sound, gain, atTime, voiceTarget);
    return;
  }

  withVoice({
    type: 'square',
    frequency: 1660,
    gain: clamp(gain, 0, 0.2),
    attack: 0.002,
    release: 0.045,
    filterFrequency: 3000,
    atTime,
  }, voiceTarget);
}

export function triggerBackbeatAccent(sound?: RiffCycleSoundSettings, gain = 0.11, atTime?: number, target?: VoiceTarget): void {
  if (gain <= 0) {
    return;
  }
  const context = target?.context ?? getAudioContext();
  const voiceTarget = sound && context
    ? { ...target, context, outputToSpeakers: target?.outputToSpeakers ?? true, reverbAmount: sound.referenceReverbAmount ?? 0 }
    : target;
  if (sound && sound.palette !== 'architectural') {
    triggerBackbeatPalette(sound, gain, atTime, voiceTarget);
    return;
  }

  withVoice({
    type: 'triangle',
    frequency: 820,
    gain: clamp(gain, 0, 0.24),
    attack: 0.002,
    release: 0.12,
    filterFrequency: 1760,
    atTime,
  }, voiceTarget);
}

export function triggerSubdivisionPulse(sound?: RiffCycleSoundSettings, gain?: number, atTime?: number, target?: VoiceTarget): void {
  const softPercussion = sound?.palette === 'metal-tick' || sound?.palette === 'muted-djent';
  const baseGain = gain ?? 0.014;
  if (baseGain <= 0) {
    return;
  }
  const context = target?.context ?? getAudioContext();
  const voiceTarget = sound && context
    ? { ...target, context, outputToSpeakers: target?.outputToSpeakers ?? true, reverbAmount: sound.subdivisionReverbAmount ?? 0 }
    : target;
  withVoice({
    type: softPercussion ? 'sine' : 'triangle',
    frequency: softPercussion ? 1560 : 2140,
    gain: clamp(baseGain, 0, 0.12),
    attack: 0.0015,
    release: softPercussion ? 0.028 : 0.032,
    filterFrequency: softPercussion ? 2400 : 3000,
    filterType: softPercussion ? 'lowpass' : 'highpass',
    filterQ: 0.74,
    atTime,
  }, voiceTarget);
}

export function triggerBarMarkerCue(sound?: RiffCycleSoundSettings, atTime?: number, target?: VoiceTarget): void {
  const softLowPalette = sound?.palette === 'low-pulse' || sound?.palette === 'deep-architectural';
  const softPercussion = sound?.palette === 'metal-tick' || sound?.palette === 'muted-djent';
  withVoice({
    type: 'sine',
    frequency: softLowPalette ? 460 : softPercussion ? 660 : 760,
    gain: softLowPalette ? 0.018 : 0.014,
    attack: 0.004,
    release: softLowPalette ? 0.11 : 0.082,
    filterFrequency: softLowPalette ? 820 : 1320,
    filterType: softPercussion ? 'lowpass' : 'bandpass',
    filterQ: 0.72,
    atTime,
  }, target);
}

export function triggerRiffPulse(options: {
  frequency: number;
  gain: number;
  accented: boolean;
  phraseIndex: number;
  sound: RiffCycleSoundSettings;
  atTime?: number;
  target?: VoiceTarget;
}): void {
  const frequency = mapRiffPitch(
    options.frequency,
    options.sound,
    options.phraseIndex,
    options.accented,
  );
  const context = options.target?.context ?? getAudioContext();
  const voiceTarget = context
    ? { ...options.target, context, outputToSpeakers: options.target?.outputToSpeakers ?? true, reverbAmount: options.sound.reverbAmount ?? 0 }
    : options.target;
  triggerPaletteRiff(
    options.sound.palette,
    frequency,
    options.gain,
    options.accented,
    options.sound.accentPush,
    options.atTime,
    voiceTarget,
  );
}

export function triggerResetCue(sound?: RiffCycleSoundSettings, atTime?: number, target?: VoiceTarget): void {
  const context = target?.context ?? getAudioContext();
  if (!context) {
    return;
  }

  const now = atTime ?? context.currentTime;

  if (sound?.palette === 'muted-djent' || sound?.palette === 'metal-tick' || sound?.palette === 'low-pulse') {
    withVoice({
      type: sound.palette === 'metal-tick' ? 'sine' : 'triangle',
      frequency: sound.palette === 'low-pulse' ? 180 : sound.palette === 'metal-tick' ? 520 : 260,
      gain: 0.04,
      attack: 0.002,
      release: 0.09,
      filterFrequency: sound.palette === 'low-pulse' ? 420 : 780,
      atTime: now,
    }, target);
    return;
  }

  withVoice({
    type: 'triangle',
    frequency: 420,
    gain: 0.045,
    attack: 0.002,
    release: 0.08,
    filterFrequency: 1200,
    atTime: now,
  }, target);

  const oscillator = context.createOscillator();
  const gainNode = context.createGain();
  const filter = context.createBiquadFilter();

  oscillator.type = 'square';
  oscillator.frequency.setValueAtTime(1240, now);
  oscillator.frequency.exponentialRampToValueAtTime(760, now + 0.06);
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(680, now);

  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.exponentialRampToValueAtTime(0.03, now + 0.004);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

  oscillator.connect(filter);
  filter.connect(gainNode);
  if (target?.outputToSpeakers ?? true) {
    gainNode.connect(context.destination);
  }
  if (target?.destination) {
    gainNode.connect(target.destination);
  }
  if (recordingDestination) {
    gainNode.connect(recordingDestination);
  }
  oscillator.start(now);
  oscillator.stop(now + 0.11);
}

/** The starting pulse uses the Riff reference voice; the new pulse has a distinct tick. */
export function triggerModulationPulse(role: ModulationPulseRole, gain = .055, atTime?: number, target?: VoiceTarget, sound?: RiffCycleSoundSettings): void {
  if (gain <= 0) return;
  if (role === 'source') {
    triggerReferencePulse(sound, gain, atTime, target);
    return;
  }
  const context = target?.context ?? getAudioContext();
  if (!context) return;
  let buffer = modulationTickCache.get(context);
  if (!buffer) {
    const samples = modulationTickSamples(context.sampleRate);
    buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.getChannelData(0).set(samples);
    modulationTickCache.set(context, buffer);
  }
  const source = context.createBufferSource();
  const level = context.createGain();
  const now = atTime ?? context.currentTime;
  source.buffer = buffer;
  level.gain.setValueAtTime(clamp(gain, 0, .16), now);
  source.connect(level);
  connectInstrumentOutput(level, context, target);
  source.onended = () => { source.disconnect(); level.disconnect(); };
  source.start(now);
  source.stop(now + buffer.duration);
}
