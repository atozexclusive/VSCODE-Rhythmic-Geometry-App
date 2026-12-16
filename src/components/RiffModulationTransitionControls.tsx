import SequenceSave, {type SequenceLibrary} from './SequenceSave';
import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronDown, Copy, Ellipsis, GripVertical, Minus, Play, Plus, Square, Trash2 } from 'lucide-react';
import { useModulationTransitionStage, type ModulationTransitionStatus } from '../hooks/useModulationTransitionStage';
import { RIFF_MAX_STEP_COUNT, type RiffCycleStudy } from '../lib/riffCycleStudy';
import { modulationNoteName, modulationRelationship, modulationRiffSubdivisions } from '../lib/riffModulation';
import { createModulationTransition, firstTransitionGroup, type TransitionGroup, MAX_STAGES, pulses, transitionPresets, tempoJourney, returnRelationship, type TransitionRow } from '../lib/riffModulationTransition';
import { fitModulationSequence } from '../lib/modulationSequenceExport';
import './TransitionSequencer.css';

export type ModulationTransitionControls = ModulationTransitionStatus & {
  library?: SequenceLibrary;
  getStudy: () => RiffCycleStudy;
  source: RiffCycleStudy;
  getCycle: () => number;
  stage: number | null;
  play: (subdivision: number) => void;
  audition: (index: number) => void;
  stop: () => void;
  keep: () => void;
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  subdivision: number;
  setGroups: (first: TransitionGroup, following: TransitionGroup[]) => void;
};

function PulseIcon({ pulse, outer, inner }: { pulse: TransitionRow['pulse']; outer: number; inner: number }) {
  const shape = (n: number, r: number, opacity: number) => {
    const points = Array.from({ length: Math.min(n, 24) }, (_, i) => {
      const a = i * 2 * Math.PI / Math.min(n, 24);
      return [12 + r * Math.sin(a), 12 - r * Math.cos(a)].join(',');
    });
    return n === 1 ? <circle cx="12" cy="12" r={r} opacity={opacity}/> :
      <polygon points={points.join(' ')} opacity={opacity}/>;
  };
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden>
    {shape(outer, 10.5, pulse === 'Imply' ? .28 : 1)}
    {(pulse === 'Overlap' || pulse === 'Imply') && shape(inner, 6, 1)}
    {pulse === 'Adopt' && <path d="M12 16V9m-3 3 3-3 3 3"/>}
  </svg>;
}

export default function RiffModulationTransitionControls({ transition: t, disabled }: {
  transition: ModulationTransitionControls; disabled: boolean;
}) {
  const stage = useModulationTransitionStage(t);
  const cycle = useSyncExternalStore(t.subscribe, t.getCycle, t.getCycle);
  const { source, subdivision } = t;
  const [expanded, setExpanded] = useState<number | null>(0);
  const groups = [firstTransitionGroup(source, subdivision), ...source.modulation?.nextModulations ?? []];
  const plan = useMemo(() => createModulationTransition(source, subdivision), [source, subdivision]);
  const seconds = plan ? fitModulationSequence(plan).seconds : 0;
  const allRows = groups.flatMap(group => group.rows);
  const complete = stage === allRows.length;
  const running = stage !== null && !complete;
  const total = allRows.reduce((sum, row) => sum + row.cycles, 0);
  const tempo = (n: number) => Number(n.toFixed(1));
  const start = plan?.original.reference.bpm ?? source.reference.bpm;
  const [adding, setAdding] = useState(false);
  const journey = tempoJourney(plan?.stages ?? [], start);
  const currentStop = stage === null ? -1 : journey.filter(stop => stop.stage <= stage).length - 1;
  const lastGroup = groups[groups.length - 1];
  const previous = journey[journey.length - 2];
  const back = previous && returnRelationship(journey[journey.length - 1].bpm, previous.bpm, lastGroup.subdivision);
  const save = ([first, ...following]: TransitionGroup[]) => t.setGroups(first, following);
  function addGroup(choice: 'Repeat' | 'Custom' | 'Return') {
    const rows = choice === 'Repeat' ? lastGroup.rows : transitionPresets.Quick;
    save([...groups, { ...lastGroup, ...(choice === 'Return' ? back : {}), rows: rows.map(row => ({ ...row })) }]);
    setAdding(false);
    setExpanded(groups.length);
  }
  let offset = 0;
  let bpm = start;
  return <section className="transition-seq" aria-label="Transition sequencer">
    <div className="ts-bar">
      <div>
        <div className="ts-journey" aria-label="Tempo journey">
          {journey.map((stop,i) => <span key={stop.stage}>
            {i > 0 && <i>→</i>}<strong aria-current={i === currentStop ? 'step' : undefined}>{tempo(stop.bpm)}</strong>
          </span>)}<small>BPM</small>
        </div>
        <small>{total} {total === 1 ? 'cycle' : 'cycles'}{plan && ' · ' + Number(seconds.toFixed(1)) + 's'}</small>
      </div>
      {running ? <button type="button" onClick={t.stop}><Square size={12}/> Stop</button> :
        <button type="button" className="ts-play" aria-label="Play modulation transition" disabled={!plan || (disabled && !complete)}
          onClick={() => t.play(subdivision)}><Play size={14}/>{complete ? 'Replay' : 'Play'}</button>}
      {complete && <button type="button" onClick={t.keep}><Check size={14}/>Keep</button>}
    </div>
    {t.library && !running && <SequenceSave library={t.library} disabled={!plan} lockLoad={complete}
      suggestion={journey.map(stop => tempo(stop.bpm)).join(' → ') + ' BPM'}/>}
    {complete && <button type="button" onClick={t.stop}>Restore starting setup</button>}
    {!plan && <small role="alert">Adjust the grouping or subdivision to keep each pulse within 45–320 BPM.</small>}
    {groups.map((group, index) => {
      const firstStage = offset;
      offset += group.rows.length;
      const active = stage !== null && stage >= firstStage && stage < offset;
      const open = running ? active : expanded === index;
      const from = bpm;
      const target = from * group.subdivision / (4 * group.count);
      if (group.rows[group.rows.length - 1].pulse === 'Adopt') bpm = target;
      const relation = modulationRelationship(plan?.groups[index] ?? source);
      const duration = plan && (plan.stageBoundaries[offset] - plan.stageBoundaries[firstStage]) * seconds / plan.stageBoundaries[allRows.length];
      const update = (patch: Partial<TransitionGroup>) => save(groups.map((item, j) => j === index ? {...item, ...patch} : item));
      return <div className="ts-group" key={index} data-active={active}>
        <button className="ts-heading" type="button" aria-expanded={open} disabled={running}
          onClick={() => setExpanded(open ? null : index)}>
          <span className="ts-title"><ChevronDown size={14}/><b>Modulation {index + 1}</b>
          <span>{tempo(from)} {bpm === from && target !== from ? '⇢' : '→'} {tempo(target)} BPM</span></span>
          {!open && <span className="ts-summary">
            <small>{group.count} {modulationNoteName(group.subdivision,group.count,true)} · {group.rows.reduce((n,r) => n+r.cycles,0)} cycles{duration ? ' · ' + tempo(duration) + 's' : ''}</small>
            <span className="ts-mini">{group.rows.map((row,i) => <PulseIcon key={i} pulse={row.pulse} outer={relation.sourceBeats} inner={relation.newBeats}/>)}</span>
          </span>}
        </button>
        {open && <fieldset disabled={stage !== null}>
          {group.rows[group.rows.length - 1].pulse !== 'Adopt' && <small>Ends at {tempo(from)} BPM. Finish on Adopt to carry the new tempo forward.</small>}
          <div className="ts-settings">
            <div className="ts-count">
              <button type="button" aria-label="Decrease grouping" disabled={group.count <= 1} onClick={() => update({count: group.count - 1})}><Minus size={13}/></button>
              <span>{group.count}</span>
              <button type="button" aria-label="Increase grouping" disabled={group.count >= RIFF_MAX_STEP_COUNT} onClick={() => update({count: group.count + 1})}><Plus size={13}/></button>
            </div>
            <select aria-label="Modulation subdivision" value={group.subdivision} onChange={e => update({subdivision:Number(e.target.value)})}>
              {modulationRiffSubdivisions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {index > 0 && <button type="button" aria-label="Remove modulation" onClick={() => {
              save(groups.filter((_, j) => j !== index));
              setExpanded(index - 1);
            }}><Trash2 size={14}/></button>}
          </div>
          <GroupRows audition={() => t.audition(index)} playable={Boolean(plan) && !disabled} group={group} study={plan?.groups[index] ?? source} stage={active ? stage! - firstStage : null}
            cycle={cycle} update={update}/>
        </fieldset>}
      </div>;
    })}
    <div className="ts-bar">
      <button type="button" disabled={stage !== null || !plan} aria-expanded={adding} onClick={() => setAdding(!adding)}><Plus size={14}/>New modulation</button>
      <small>{t.enabled ? 'Export full sequence' : 'Export clip only'}</small>
    </div>
    {adding && stage === null && <div className="ts-choices">
      <button type="button" onClick={() => addGroup('Repeat')}>Repeat<small>Copy the last group</small></button>
      <button type="button" onClick={() => addGroup('Custom')}>Custom<small>Edit a quick sequence</small></button>
      {back && <button type="button" onClick={() => addGroup('Return')}>Return<small>To {tempo(previous.bpm)} BPM</small></button>}
    </div>}
  </section>;
}

function GroupRows({ group, study, stage, cycle, update, audition, playable }: {
  audition: () => void; playable: boolean;
  group: TransitionGroup; study: RiffCycleStudy; stage: number | null; cycle: number;
  update: (patch: Partial<TransitionGroup>) => void;
}) {
  const [menu, setMenu] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const dragged = useRef(false);
  const { rows, fit: subdivision } = group;
  const relation = modulationRelationship(study);
  const full = rows.length >= MAX_STAGES;
  const change = (rows: TransitionRow[]) => { setMenu(null); update({rows}); };
  function move(from: number, to: number) {
    const copy = rows.slice();
    copy.splice(to, 0, ...copy.splice(from, 1));
    change(copy);
  }
  return <>
      <div className="ts-presets" role="group" aria-label="Stage presets">
        {Object.entries(transitionPresets).map(([name,preset]) => <button key={name} type="button"
          aria-pressed={rows.length === preset.length && rows.every((row,i) => row.pulse === preset[i].pulse && row.subs === preset[i].subs && row.cycles === preset[i].cycles)}
          onClick={() => change(preset.map(row => ({...row})))}>{name}</button>)}
      </div>
      <div className="ts-grid ts-labels"><span/><span>Pulse</span><span>Subs</span><span>Cycles</span></div>
      <ol ref={list}>
        {rows.map((row, i) => {
          const patch = (fields: Partial<TransitionRow>) => change(rows.map((item, j) => i === j ? {...item, ...fields} : item));
          const label = 'Stage ' + (i + 1);
          const current = stage === i;
          return <li key={i} aria-current={current ? 'step' : undefined} data-drop={target === i}>
            <div className="ts-grid">
              <button type="button" className="ts-grip" aria-label={label + ' reorder'} aria-expanded={menu === i}
                onPointerDown={e => {
                  dragged.current = false;
                  if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={e => {
                  if (!e.currentTarget.hasPointerCapture(e.pointerId) || !list.current) return;
                  const index = Array.from(list.current.children).findIndex(el => {
                    const rect = el.getBoundingClientRect();
                    return e.clientY >= rect.top && e.clientY < rect.bottom;
                  });
                  if (index >= 0 && index !== i) dragged.current = true;
                  setTarget(index < 0 || index === i ? null : index);
                }}
                onPointerCancel={() => setTarget(null)}
                onPointerUp={() => { if (target !== null) move(i, target); setTarget(null); }}
                onClick={e => { if (!dragged.current || e.detail === 0) setMenu(menu === i ? null : i); }}>
                <GripVertical size={15}/>
              </button>
              <label className="ts-pulse" data-pulse={row.pulse}>
                <PulseIcon pulse={row.pulse} outer={relation.sourceBeats} inner={relation.newBeats}/>
                {row.pulse}<ChevronDown size={11}/>
                <select aria-label={label + ' pulse'} value={row.pulse} onChange={e => patch({pulse: e.target.value as TransitionRow['pulse']})}>
                  {pulses.map(p => <option key={p}>{p}</option>)}
                </select>
              </label>
              <button type="button" aria-label={label + ' subdivisions'} aria-pressed={row.subs} onClick={() => patch({subs: !row.subs})}>
                <span className="ts-switch"/>
              </button>
              <div className="ts-count">
                <button type="button" aria-label={label + ' fewer cycles'} disabled={row.cycles <= 1} onClick={() => patch({cycles: row.cycles - 1})}><Minus size={13}/></button>
                <span>{current ? cycle + '/' : ''}{row.cycles}</span>
                <button type="button" aria-label={label + ' more cycles'} disabled={row.cycles >= 32} onClick={() => patch({cycles: row.cycles + 1})}><Plus size={13}/></button>
              </div>
              <button type="button" aria-label={label + ' actions'} aria-expanded={menu === i} onClick={() => setMenu(menu === i ? null : i)}><Ellipsis size={15}/></button>
            </div>
            {menu === i && <div className="ts-actions">
              <button type="button" aria-label="Move stage up" disabled={!i} onClick={() => move(i,i-1)}><ArrowUp size={15}/></button>
              <button type="button" aria-label="Move stage down" disabled={i === rows.length-1} onClick={() => move(i,i+1)}><ArrowDown size={15}/></button>
              <button type="button" disabled={full} onClick={() => change([...rows.slice(0,i+1), {...row}, ...rows.slice(i+1)])}><Copy size={13}/>Duplicate</button>
              <button type="button" disabled={rows.length === 1} onClick={() => change(rows.filter((_,j) => i !== j))}><Trash2 size={13}/>Delete</button>
            </div>}
          </li>;
        })}
      </ol>
      <div className="ts-bar">
        <button type="button" disabled={full} onClick={() => change([...rows, {pulse:'Main', subs:false, cycles:2}])}><Plus size={14}/>Add stage</button>
        <button type="button" disabled={!playable} onClick={audition}><Play size={12}/>Play group</button>
      </div>
      {rows.some(row => row.pulse === 'Adopt') && <div className="ts-bar">
        <small>After Adopt</small>
        <select aria-label="Transition final riff subdivision" value={subdivision} onChange={e => update({fit:Number(e.target.value)})}>
          {modulationRiffSubdivisions.map(o => <option key={o.value} value={o.value}>Fit · {o.short}</option>)}
        </select>
      </div>}
  </>;
}
