import { usePets } from '../../state/pets';
import { FolderBar as Bar } from '../FolderBar';
import type { FolderView } from '../../engine/folders';

/** Drag data type for pets dropped onto a folder. */
export const PET_DRAG = 'application/x-w101-pets';

/** The folder tabs on the Pets page. */
export function FolderBar({ view, setView }: { view: FolderView; setView: (v: FolderView) => void }) {
  const { pets, dispatch } = usePets();
  return (
    <Bar view={view} setView={setView} folders={pets.folders} items={pets.pets} noun={['pet', 'pets']} drag={PET_DRAG}
      onSave={(folder) => dispatch({ type: 'saveFolder', folder })}
      onDelete={(id) => dispatch({ type: 'deleteFolder', id })}
      onTag={(ids, folder, on) => dispatch({ type: 'folderPets', ids, folder, on })} />
  );
}
