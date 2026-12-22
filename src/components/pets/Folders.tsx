import { useState } from 'react';
import { ALL, FOLDER_COLORS, NO_FOLDER, inFolder, newFolder, sortFolders, type FolderView, type PetFolder } from '../../engine/pets';
import { usePets } from '../../state/pets';

/** Drag data type for pets dropped onto a folder. */
export const PET_DRAG = 'application/x-w101-pets';

function FolderForm({ start, onSave, onCancel }: { start: PetFolder; onSave: (f: PetFolder) => void; onCancel: () => void }) {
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

/** Folder tabs above the table: pick one to see its pets, drop pets on one to move them there. */
export function FolderBar({ view, setView }: { view: FolderView; setView: (v: FolderView) => void }) {
  const { pets, dispatch } = usePets();
  const [form, setForm] = useState<PetFolder | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const folders = sortFolders(pets.folders);
  const count = (v: FolderView) => pets.pets.filter((p) => inFolder(p, v, pets.folders)).length;
  const current = folders.find((f) => f.id === view);

  const drop = (target: string | null) => (e: React.DragEvent) => {
    e.preventDefault();
    setOver(null);
    const ids = JSON.parse(e.dataTransfer.getData(PET_DRAG) || '[]') as string[];
    // Dropping on a folder adds the pets to it (they stay in their other folders); on No folder takes them out of all.
    if (ids.length) dispatch({ type: 'folderPets', ids, folder: target, on: target !== null });
  };
  const dropProps = (key: string, target: string | null) => ({
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes(PET_DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(key); } },
    onDragLeave: () => setOver((o) => (o === key ? null : o)),
    onDrop: drop(target),
  });

  const save = (f: PetFolder) => {
    const isNew = !pets.folders.some((x) => x.id === f.id);
    dispatch({ type: 'saveFolder', folder: f });
    if (isNew) setView(f.id);
    setForm(null);
  };

  return (
    <div className="folder-bar">
      <div className="folder-tabs" role="tablist" aria-label="Folders">
        <button role="tab" aria-selected={view === ALL} className={'folder-tab' + (view === ALL ? ' on' : '')} onClick={() => setView(ALL)}>
          All pets <span className="n">{pets.pets.length}</span>
        </button>
        {folders.map((f) => (
          <button key={f.id} role="tab" aria-selected={view === f.id} className={'folder-tab' + (view === f.id ? ' on' : '') + (over === f.id ? ' drop' : '')}
            style={{ ['--c' as string]: f.color }} onClick={() => setView(f.id)} {...dropProps(f.id, f.id)} title={`Show ${f.name}. Drop pets here to add them to it.`}>
            <span className="folder-dot" />{f.name} <span className="n">{count(f.id)}</span>
          </button>
        ))}
        {folders.length > 0 && (
          <button role="tab" aria-selected={view === NO_FOLDER} className={'folder-tab muted' + (view === NO_FOLDER ? ' on' : '') + (over === NO_FOLDER ? ' drop' : '')}
            onClick={() => setView(NO_FOLDER)} {...dropProps(NO_FOLDER, null)} title="Pets in no folder. Drop pets here to take them out of every folder.">
            No folder <span className="n">{count(NO_FOLDER)}</span>
          </button>
        )}
        {!form && <button className="folder-tab add" onClick={() => setForm(newFolder('', FOLDER_COLORS[pets.folders.length % FOLDER_COLORS.length]))}>+ New folder</button>}
      </div>
      {form && <FolderForm key={form.id} start={form} onSave={save} onCancel={() => setForm(null)} />}
      {current && !form && (
        <div className="row gap folder-actions">
          <span className="hint">A pet can be in several folders. Drag pets onto a folder tab to add them, or select them and use Add to folder or Remove from folder.</span>
          <span className="grow" />
          <button className="small ghost" onClick={() => setForm(current)}>Rename</button>
          <button className="small ghost danger" onClick={() => {
            const n = count(current.id);
            if (confirm(`Delete the folder “${current.name}”?${n ? ` Its ${n} pet${n === 1 ? '' : 's'} stay, just not in this folder.` : ''}`)) {
              dispatch({ type: 'deleteFolder', id: current.id });
              setView(ALL);
            }
          }}>Delete folder</button>
        </div>
      )}
    </div>
  );
}
