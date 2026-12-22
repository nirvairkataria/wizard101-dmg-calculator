import { useState } from 'react';
import { ALL, FOLDER_COLORS, NO_FOLDER, inFolder, newFolder, sortFolders, type Folder, type Foldered, type FolderView } from '../engine/folders';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const an = (s: string) => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;

function FolderForm({ start, onSave, onCancel }: { start: Folder; onSave: (f: Folder) => void; onCancel: () => void }) {
  const [f, setF] = useState(start);
  return (
    <form className="folder-form row gap wrap" onSubmit={(e) => { e.preventDefault(); if (f.name.trim()) onSave(f); }}>
      <input value={f.name} autoFocus placeholder="Folder name, e.g. Damage" aria-label="Folder name" onChange={(e) => setF({ ...f, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') onCancel(); }} />
      <span className="swatches" role="radiogroup" aria-label="Colour">
        {FOLDER_COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={f.color === c} className={'swatch' + (f.color === c ? ' on' : '')} style={{ background: c }} onClick={() => setF({ ...f, color: c })} title="Colour" />
        ))}
      </span>
      <button type="submit" className="small primary" disabled={!f.name.trim()}>Save</button>
      <button type="button" className="small ghost" onClick={onCancel}>Cancel</button>
    </form>
  );
}

export interface FolderBarProps {
  view: FolderView;
  setView: (v: FolderView) => void;
  folders: Folder[];
  items: Foldered[];
  /** What the items are called: ['pet', 'pets'] or ['item', 'gear']. */
  noun: [string, string];
  /** The drag data type rows set (a JSON list of ids). */
  drag: string;
  onSave: (f: Folder) => void;
  onDelete: (id: string) => void;
  /** Put items in a folder (on) or take them out; folder null with on false: out of every folder. */
  onTag: (ids: string[], folder: string | null, on: boolean) => void;
}

/** Folder tabs above a table: pick one to see what's in it, drop rows on one to add them to it. */
export function FolderBar({ view, setView, folders: all, items, noun: [one, many], drag, onSave, onDelete, onTag }: FolderBarProps) {
  const [form, setForm] = useState<Folder | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const folders = sortFolders(all);
  const count = (v: FolderView) => items.filter((p) => inFolder(p, v, all)).length;
  const current = folders.find((f) => f.id === view);

  const drop = (target: string | null) => (e: React.DragEvent) => {
    e.preventDefault();
    setOver(null);
    const ids = JSON.parse(e.dataTransfer.getData(drag) || '[]') as string[];
    // Dropping on a folder adds the items to it (they stay in their other folders); on No folder takes them out of all.
    if (ids.length) onTag(ids, target, target !== null);
  };
  const dropProps = (key: string, target: string | null) => ({
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes(drag)) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(key); } },
    onDragLeave: () => setOver((o) => (o === key ? null : o)),
    onDrop: drop(target),
  });

  const save = (f: Folder) => {
    const isNew = !all.some((x) => x.id === f.id);
    onSave(f);
    if (isNew) setView(f.id);
    setForm(null);
  };

  return (
    <div className="folder-bar">
      <div className="folder-tabs" role="tablist" aria-label="Folders">
        <button role="tab" aria-selected={view === ALL} className={'folder-tab' + (view === ALL ? ' on' : '')} onClick={() => setView(ALL)}>
          All {many} <span className="n">{items.length}</span>
        </button>
        {folders.map((f) => (
          <button key={f.id} role="tab" aria-selected={view === f.id} className={'folder-tab' + (view === f.id ? ' on' : '') + (over === f.id ? ' drop' : '')}
            style={{ ['--c' as string]: f.color }} onClick={() => setView(f.id)} {...dropProps(f.id, f.id)} title={`Show ${f.name}. Drop ${many} here to add them to it.`}>
            <span className="folder-dot" />{f.name} <span className="n">{count(f.id)}</span>
          </button>
        ))}
        {folders.length > 0 && (
          <button role="tab" aria-selected={view === NO_FOLDER} className={'folder-tab muted' + (view === NO_FOLDER ? ' on' : '') + (over === NO_FOLDER ? ' drop' : '')}
            onClick={() => setView(NO_FOLDER)} {...dropProps(NO_FOLDER, null)} title={`${cap(many)} in no folder. Drop ${many} here to take them out of every folder.`}>
            No folder <span className="n">{count(NO_FOLDER)}</span>
          </button>
        )}
        {!form && <button className="folder-tab add" onClick={() => setForm(newFolder('', FOLDER_COLORS[all.length % FOLDER_COLORS.length]))}>+ New folder</button>}
      </div>
      {form && <FolderForm key={form.id} start={form} onSave={save} onCancel={() => setForm(null)} />}
      {current && !form && (
        <div className="row gap folder-actions">
          <span className="hint">{cap(an(one))} can be in several folders. Drag {many} onto a folder tab to add them, or select them and use Add to folder or Remove from folder.</span>
          <span className="grow" />
          <button className="small ghost" onClick={() => setForm(current)}>Rename</button>
          <button className="small ghost danger" onClick={() => {
            const n = count(current.id);
            if (confirm(`Delete the folder “${current.name}”?${n ? ` ${n === 1 ? `Its ${one} stays` : `Its ${n} ${many} stay`}, just not in this folder.` : ''}`)) {
              onDelete(current.id);
              setView(ALL);
            }
          }}>Delete folder</button>
        </div>
      )}
    </div>
  );
}
