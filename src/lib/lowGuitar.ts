export type LowGuitar = { tuning: number; articulation: 'auto' | 'mute' | 'open' | 'compose' };
export const defaultGuitar: LowGuitar = { tuning: 30, articulation: 'auto' };

// Keep the low string as a pedal tone. Lift a response note by one or
// three frets, then approach the next downbeat from one fret above.
export function composeGuitarOffset(
  phrase: { activeSteps: readonly boolean[]; accents: readonly boolean[] },
  index: number, step: number,
): number {
  const { activeSteps, accents } = phrase;
  const hits = activeSteps.flatMap((active, i) => active ? [i] : []);
  if (!hits.includes(index)) return 0;
  const pass = Math.floor((step - index) / activeSteps.length) % 4;
  if (hits.length === 1) return [0, 1, 0, 3][pass];

  const last = hits[hits.length - 1];
  const response = hits.find(i => i !== hits[0] && accents[i])
    ?? hits[Math.floor(hits.length / 2)];
  if (index === last && pass === 3) return 1;
  if (index === response) return [1, 3, 1, 0][pass];
  return 0;
}

const decoded = new WeakMap<AudioContext, AudioBuffer[][]>();
const banks = new WeakMap<AudioContext, Promise<AudioBuffer[][]>>();
export function loadGuitar(context: AudioContext) {
  const cached = banks.get(context);
  if (cached) return cached;
  const promise = Promise.all(['mute','open'].map((name, kind) =>
    Promise.all([1,2,3,4].map(async take => {
      const response = await fetch(`/audio/low-guitar/${name}${take}.wav`);
      if (!response.ok) throw new Error('Could not load guitar recordings');
      const audio = await context.decodeAudioData(await response.arrayBuffer());
      // Blend the end of the sustain into the material immediately before loopStart.
      if (kind === 1) {
        const length = Math.round(audio.sampleRate * .1);
        const start = Math.round(audio.sampleRate * .7);
        const end = Math.round(audio.sampleRate * 1.4);
        for (let c = 0; c < audio.numberOfChannels; c++) {
          const data = audio.getChannelData(c);
          for (let i = 0; i < length; i++) {
            const phase = i / length * Math.PI / 2;
            data[end-length+i] = data[end-length+i]*Math.cos(phase) + data[start-length+i]*Math.sin(phase);
          }
        }
      }
      return audio;
    }))
  ));
  void promise.then(bank => decoded.set(context, bank), () => {});
  banks.set(context, promise);
  promise.catch(() => banks.delete(context));
  return promise;
}

// Each recording gets its own string so scheduling export never cuts off live audio.
export class GuitarString {
  private current?: { source: AudioBufferSourceNode; level: GainNode };
  private takes = [0, 0];
  private pending = 0;
  private bank?: AudioBuffer[][];
  private readonly context: AudioContext;
  private readonly output: AudioNode;
  constructor(context: AudioContext, output: AudioNode) {
    this.context = context;
    this.output = output;
    this.bank = decoded.get(context);
  }

  stop(at = this.context.currentTime) {
    this.pending++;
    if (!this.current) return;
    const {source, level} = this.current;
    this.current = undefined;
    level.gain.setValueAtTime(level.gain.value, at);
    level.gain.linearRampToValueAtTime(0, at + .005);
    source.stop(at + .006);
  }

  hit(settings: LowGuitar, accent: boolean, gain: number, at = this.context.currentTime) {
    this.stop(at);
    if (!this.bank) {
      const ticket = this.pending;
      void loadGuitar(this.context).then(bank => {
        this.bank = bank;
        if (ticket === this.pending) this.hit(settings, accent, gain, Math.max(at, this.context.currentTime));
      }, () => {});
      return;
    }
    const open = settings.articulation === 'auto' || settings.articulation === 'compose' ? accent : settings.articulation === 'open';
    const kind = open ? 1 : 0;
    const source = this.context.createBufferSource();
    const level = this.context.createGain();
    source.buffer = this.bank[kind][this.takes[kind]++ % 4];
    source.playbackRate.value = 2 ** ((settings.tuning - 30) / 12);
    if (open) {
      source.loop = true;
      source.loopStart = .7;
      source.loopEnd = 1.4;
    }
    level.gain.value = Math.min(.85, gain * 4);
    source.connect(level).connect(this.output);
    source.onended = () => {
      if (this.current?.source === source) this.current = undefined;
      source.disconnect();
      level.disconnect();
    };
    this.current = {source, level};
    source.start(at);
  }
}
