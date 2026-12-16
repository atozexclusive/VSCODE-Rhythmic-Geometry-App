import { useState } from 'react';
import { Save } from 'lucide-react';
import './TransitionSequencer.css';

export type SequenceLibrary = {
    entries: { id: string; name: string }[];
    activeId: string | null;
    save: (name: string, updateId?: string) => boolean;
    load: (id: string) => void;
  };

export default function SequenceSave({library,suggestion,disabled=false,lockLoad=false}: {
  library: SequenceLibrary; suggestion: string; disabled?: boolean; lockLoad?: boolean;
}) {
  const [saveName, setSaveName] = useState<string | null>(null);
  const saved = library.entries.find(entry => entry.id === library.activeId);
  return <div className="ts-library">
      {saveName === null ? <>
        <button type="button" disabled={disabled} onClick={() => setSaveName(saved?.name ?? suggestion)}>
          <Save size={13}/>Save
        </button>
        {library.entries.length > 0 && <select aria-label="Saved sequences" value="" disabled={lockLoad}
          onChange={e => library.load(e.target.value)}>
          <option value="" disabled>Saved sequences ({library.entries.length})</option>
          {library.entries.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select>}
      </> : <>
        <input aria-label="Sequence name" placeholder="Sequence name" maxLength={80} value={saveName}
          onFocus={e => e.target.select()} onChange={e => setSaveName(e.target.value)}
          onKeyDown={e => {
            e.stopPropagation();
            if (e.key === 'Escape') setSaveName(null);
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (saveName.trim() && library.save(saveName.trim())) setSaveName(null);
            }
          }}/>
        <button type="button" onClick={() => setSaveName(null)}>Cancel</button>
        {saved && <button type="button" disabled={!saveName.trim()} onClick={() => {
          if (library.save(saveName.trim(),saved.id)) setSaveName(null);
        }}>Update</button>}
        <button type="button" disabled={!saveName.trim()} onClick={() => {
          if (library.save(saveName.trim())) setSaveName(null);
        }}>{saved ? 'Save copy' : 'Save sequence'}</button>
      </>}
    </div>;
}
