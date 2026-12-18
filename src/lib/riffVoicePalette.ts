import type { RiffCycleStudy, RiffVoiceEvent, RiffVoiceInstrument, RiffVoiceSurface, RiffSequenceCellLabel } from './riffCycleStudy';

export const voicePalette = {
  kick: { name:'Kick', color:'#ff9183' },
  snare: { name:'Snare', color:'#81d6ff' },
  tom: { name:'Tom', color:'#c6a1ff' },
  cymbal: { name:'Cymbal', color:'#ffd16b' },
  guitar: { name:'Guitar', color:'#6de6bf' },
};
export const instruments = Object.keys(voicePalette) as RiffVoiceInstrument[];
export const placementNames:Record<RiffVoiceSurface,string> = {beat:'Beats','reference-subdivision':'Subdivisions',subdivision:'Riff steps'};

export const grooveChoices = {
  kick: ['Follow riff', 'Follow accents', 'Steady pulse'],
  snare: ['Standard', 'Half-time', 'Double-time', 'Follow riff', 'Follow accents'],
  tom: ['Follow riff', 'Follow accents'],
  cymbal: ['Quarter notes', 'Eighth notes', 'Sixteenth notes', 'Offbeats', 'Follow riff', 'Follow accents'],
} as const;
export type DrumPart = keyof typeof grooveChoices;
export type GridPattern = typeof grooveChoices[DrumPart][number];
export type AccentLoop = { steps: boolean[]; surface: 'bar' | 'riff'; flash: boolean; custom: boolean };
export type DrumPattern = GridPattern | AccentLoop;
export type DrumGroove = Partial<Record<DrumPart, DrumPattern>>;
export type CellGrooves = Partial<Record<RiffSequenceCellLabel, DrumGroove>>;

export function grooveCell(study: RiffCycleStudy, label?: RiffSequenceCellLabel | null) {
  return (study.riffSequenceEnabled && label) || study.riffCells[0]?.label || 'A';
}

const divisions: Partial<Record<GridPattern, number>> = {
  'Quarter notes': 4, 'Eighth notes': 8, 'Sixteenth notes': 16,
};

// Never round an off-grid note to a different pulse.
export function fitsGrid(pattern: GridPattern, stepsPerBeat: number, denominator: number) {
  const division = divisions[pattern];
  if (division) return (stepsPerBeat * denominator) % division === 0;
  return !['Double-time','Offbeats'].includes(pattern) || stepsPerBeat % 2 === 0;
}

export function grooveSurface(pattern: DrumPattern): RiffVoiceSurface {
  if (typeof pattern === 'object') return 'beat';
  if (pattern === 'Follow riff' || pattern === 'Follow accents') return 'subdivision';
  if (pattern === 'Steady pulse' || pattern === 'Standard' || pattern === 'Half-time') return 'beat';
  return 'reference-subdivision';
}

export function drumNotes(study: RiffCycleStudy, label: RiffSequenceCellLabel, instrument: DrumPart,
  pattern: DrumPattern): RiffVoiceEvent[] {
  if (typeof pattern === 'object') {
    return [{voice:'drums', instrument, surface:'beat', index:0, cellLabel:label,
      repeatEverySteps:pattern.steps.length, repeatPattern:pattern.steps,
      accentSurface:pattern.surface, accentCycleFlash:pattern.flash}];
  }
  const {numerator, denominator, subdivision} = study.reference;
  const perBeat = Math.max(1, Math.round(subdivision / denominator));
  if (!fitsGrid(pattern, perBeat, denominator)) return [];
  const cell = study.riffSequenceEnabled && study.riffCells.find(c => c.label === label);
  const phrase = cell || study.riff;
  const surface = grooveSurface(pattern);
  const notes: RiffVoiceEvent[] = [];
  const add = (index: number) => notes.push({voice:'drums',instrument,surface,index,cellLabel:label});
  if (surface === 'subdivision') {
    phrase.activeSteps.forEach((hit, i) => {
      if (hit && (pattern === 'Follow riff' || phrase.accents[i])) add(i);
    });
  } else if (surface === 'beat') {
    const start = pattern === 'Standard' ? 1 : pattern === 'Half-time' ? Math.min(2,numerator-1) : 0;
    const stride = pattern === 'Standard' ? 2 : pattern === 'Half-time' ? 4 : 1;
    for (let i = start; i < numerator; i += stride) add(i);
  } else {
    const division = divisions[pattern];
    const stride = division ? perBeat * denominator / division : perBeat;
    for (let i = division ? 0 : perBeat / 2; i < numerator * perBeat; i += stride) add(i);
  }
  return notes;
}

export function setDrumPattern(study: RiffCycleStudy, label: RiffSequenceCellLabel, part: DrumPart, pattern?: DrumPattern) {
  const groove = {...study.drumGrooves?.[label]};
  if (pattern) groove[part] = pattern;
  else delete groove[part];
  return {...study, drumGrooves: {...study.drumGrooves, [label]: groove}};
}

// First direct edit turns only this generated part into ordinary editable notes.
export function detachDrum(study: RiffCycleStudy, label: RiffSequenceCellLabel, part: RiffVoiceInstrument, clear = false) {
  if (part === 'guitar') return study;
  const pattern = study.drumGrooves?.[label]?.[part];
  if (!pattern) return study;
  const retained = (study.voiceEvents ?? []).filter(e =>
    e.instrument !== part || (e.cellLabel ?? study.riffCells[0]?.label ?? 'A') !== label);
  return {...setDrumPattern(study, label, part), voiceEvents: clear ? retained :
    [...retained, ...drumNotes(study, label, part, pattern)]};
}

export function clearAllRiffVoices(study: RiffCycleStudy): RiffCycleStudy {
  return {...study, voiceEvents: [], drumGrooves: undefined, lowGuitar: undefined};
}
