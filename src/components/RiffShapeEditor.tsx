import StepCountControl from './StepCountControl';
import { useId, useState, type ReactNode } from 'react';
import { StudyShellButton } from './StudyInstrumentShell';
import type { RiffCycleStudy } from '../lib/riffCycleStudy';
import './RiffShapeEditor.css';

export default function RiffShapeEditor({ study, onStepCount, onEndingLength, onToggleEnding, bar, riffSteps, endingSteps, returnWindow, sequencer, patternTools, riffStepLabel = 'Riff Steps', guideTab, morphEditor, modulationEditor, voicesEditor }: {
  study: RiffCycleStudy;
  returnWindow?: ReactNode;
  voicesEditor?: ReactNode;
  morphEditor?: ReactNode;
  modulationEditor?: ReactNode;
  guideTab?: 'riff' | 'bar' | 'ending';
  onStepCount: (count: number) => void; onEndingLength: (count: number) => void;
  patternTools?: ReactNode;
  sequencer?: (stepEditor: ReactNode) => ReactNode; riffStepLabel?: string;
  onToggleEnding: () => void; bar: ReactNode; riffSteps: ReactNode; endingSteps: ReactNode;
}) {
  const id = useId();
  const [selectedTab, setTab] = useState<'riff' | 'bar' | 'ending'>('riff');
  const tab = guideTab ?? selectedTab;
  const accent = tab === 'ending' ? '#7FD7FF' : tab === 'bar' ? '#FF88C2' : study.riff.color;
  const stepControls = <>        <div className={`riff-step-heading flex items-center justify-between text-[10px] text-white ${tab === 'riff' && sequencer ? 'riff-step-heading-with-sequencer' : ''}`}><span>{tab === 'riff' ? riffStepLabel : 'Ending Length'}</span>
          {tab === 'ending' && <StudyShellButton className="riff-ending-power" size="compact" tone="blue" highlighted={study.landingEditEnabled} aria-pressed={study.landingEditEnabled} onClick={onToggleEnding}>{study.landingEditEnabled ? 'On' : 'Off'}</StudyShellButton>}
        </div>
        <StepCountControl value={tab === 'riff' ? study.riff.stepCount : study.landingLength}
          color={accent} label={tab === 'riff' ? 'Riff steps' : 'Ending length'}
          unit={tab === 'riff' ? 'steps' : 'slots'} min={tab === 'riff' ? 3 : 1}
          onChange={tab === 'riff' ? onStepCount : onEndingLength} />
        <div className={`riff-step-notes ${tab === 'ending' && !study.landingEditEnabled ? 'opacity-40 pointer-events-none' : ''}`} inert={tab === 'ending' && !study.landingEditEnabled ? true : undefined}>
          {tab === 'riff' ? riffSteps : endingSteps}
        </div>
        {tab === 'riff' && patternTools ? <div className="riff-step-tools">{patternTools}</div> : null}
</>;
  if (study.modulation && modulationEditor) return <div className="riff-shape-editor">{modulationEditor}</div>;
  if (voicesEditor && !study.morph && !study.modulation) return <div className="riff-shape-editor">{voicesEditor}</div>;
  if (study.morph && morphEditor) return <div className="riff-shape-editor">{morphEditor}</div>;
  return <div className="riff-shape-editor" style={{ ['--riff-editor-color' as string]: study.riff.color }}>
    <div role="tablist" aria-label="Edit pattern" className="riff-editor-tabs">
      {(['bar', 'riff', 'ending'] as const).map(value => <button key={value} id={`${id}-tab-${value}`} type="button" role="tab" aria-selected={tab === value} aria-controls={`${id}-panel`} onClick={() => setTab(value)} className="riff-editor-tab" style={{['--tab-accent' as string]:value === 'bar' ? '#FF88C2' : value === 'ending' ? '#7FD7FF' : study.riff.color}}>
        <span className="riff-editor-tab-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
          {value === 'bar' ? <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M12 4V20M4 12H20" /></> : value === 'riff' ? <><path d="M4 18L11 5L20 16Z" /><circle cx="4" cy="18" r="1.7" fill="currentColor" /><circle cx="11" cy="5" r="1.7" fill="currentColor" /><circle cx="20" cy="16" r="1.7" fill="currentColor" /></> : <><path d="M4 7H13L20 12L13 17H4" /><path d="M20 5V19" /></>}
        </svg></span><span>{value === 'riff' ? 'Riff' : value === 'bar' ? 'Bar' : 'Ending'}</span>
      </button>)}
    </div>
    <div id={`${id}-panel`} data-guide={`canvas-editor-${tab}`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`}
      className={`riff-shape-editor-panel mt-3 space-y-3 ${tab === 'riff' && sequencer ? 'riff-shape-editor-sequence' : 'rounded-xl border p-3'}`}
      style={tab === 'riff' && sequencer ? undefined : { borderColor: `${accent}26`, background: `linear-gradient(145deg, ${accent}0d, rgba(17,17,22,.65))` }}>

      {tab === 'bar' ? bar : tab === 'riff' && sequencer ? sequencer(study.riffSequenceEnabled ? stepControls :
        <div className="riff-standalone-step-editor space-y-3 rounded-xl border p-3" style={{ borderColor: `${accent}26`, background: `linear-gradient(145deg, ${accent}0d, rgba(17,17,22,.65))` }}>{stepControls}</div>
      ) : stepControls}
    </div>
    {tab === 'ending' && returnWindow && <div className="mt-1.5">{returnWindow}</div>}
  </div>;
}
