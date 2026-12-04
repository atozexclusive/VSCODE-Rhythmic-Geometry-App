/** One phase-stable, unaccented tick, reused for every proposed-pulse beat. */
export function modulationTickSamples(sampleRate: number): Float32Array {
  const samples = new Float32Array(Math.ceil(sampleRate * .05));
  const attack = .0015;
  for (let i = 0; i < samples.length; i++) {
    const seconds = i / sampleRate;
    const envelope = seconds < attack ? seconds / attack : Math.exp(-Math.log(1000) * (seconds - attack) / .03);
    const phase = 2 * Math.PI * 2300 * seconds;
    samples[i] = (Math.sin(phase) + .12 * Math.sin(phase * 3)) / 1.12 * envelope;
  }
  return samples;
}
