import { useState } from 'react';
import { SCHOOLS, type School } from '../engine/types';
import { SCHOOL_INFO } from '../data/schools';
import { accountsOf, charName, newCharacter, sharedWith, sortCharacters, type Character } from '../engine/characters';
import { defaultPlayer } from '../engine/defaults';
import { useStore } from '../state/store';

/** A dropdown of your characters (for "which wizard is this on"). */
export function CharacterSelect({ value, onChange, none = 'No character', label = 'Character', extra }: {
  value: string | undefined; onChange: (id: string | undefined) => void; none?: string; label?: string;
  /** Extra options after the characters (value → label). */
  extra?: [string, string][];
}) {
  const { state } = useStore();
  const list = sortCharacters(state.characters);
  return (
    <select value={value ?? ''} aria-label={label} onChange={(e) => onChange(e.target.value || undefined)}>
      <option value="">{none}</option>
      {list.map((c) => <option key={c.id} value={c.id}>{charName(c)}{c.school ? ` (${SCHOOL_INFO[c.school].label})` : ''}</option>)}
      {extra?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

/** The account picker for a Shared Bank: lists each account with the characters on it. */
export function AccountSelect({ value, onChange }: { value: string | undefined; onChange: (a: string) => void }) {
  const { state } = useStore();
  const accounts = accountsOf(state.characters);
  const cur = (value ?? '').trim();
  const opts = accounts.includes(cur) ? accounts : [...accounts, cur];
  return (
    <select value={cur} aria-label="Shared Bank of" onChange={(e) => onChange(e.target.value)}>
      {opts.map((a) => {
        const who = sharedWith(a, state.characters).map(charName);
        return <option key={a} value={a}>{a || (accounts.length > 1 ? 'Unnamed account' : 'My account')}{who.length ? ` (${who.join(', ')})` : ''}</option>;
      })}
    </select>
  );
}

/** Pick which character you're playing, from anywhere. */
export function CharacterSwitch() {
  const { state, dispatch } = useStore();
  if (state.characters.length < 2) return null;
  return (
    <label className="char-switch" title="The character whose stats the calculator uses">
      <span>Playing as</span>
      <select value={state.activeCharacter} onChange={(e) => dispatch({ type: 'selectCharacter', id: e.target.value })} aria-label="Playing as">
        {sortCharacters(state.characters).map((c) => <option key={c.id} value={c.id}>{charName(c)}</option>)}
      </select>
    </label>
  );
}

/** Characters at the top of the Player stats page: switch, add, set school and account, delete. */
export function CharacterBar() {
  const { state, dispatch } = useStore();
  const me = state.characters.find((c) => c.id === state.activeCharacter) ?? state.characters[0];
  const [adding, setAdding] = useState<{ name: string; copy: boolean } | null>(null);
  const accounts = accountsOf(state.characters).filter(Boolean);
  const save = (c: Character) => dispatch({ type: 'saveCharacter', character: c });
  const add = () => {
    if (!adding?.name.trim()) return;
    const stats = adding.copy ? { ...structuredClone(state.player), name: adding.name.trim() } : { ...defaultPlayer(), name: adding.name.trim() };
    dispatch({ type: 'saveCharacter', character: newCharacter({ stats, account: me.account, school: adding.copy ? me.school : null }), select: true });
    setAdding(null);
  };
  const others = sharedWith(me.account, state.characters).filter((c) => c.id !== me.id).map(charName);
  return (
    <section className="card char-bar">
      <div className="row gap wrap">
        <h2>Characters</h2>
        <div className="char-tabs" role="tablist" aria-label="Characters">
          {sortCharacters(state.characters).map((c) => (
            <button key={c.id} role="tab" aria-selected={c.id === me.id} className={'folder-tab' + (c.id === me.id ? ' on' : '')}
              style={c.school ? { ['--c' as string]: SCHOOL_INFO[c.school].color } : undefined} onClick={() => dispatch({ type: 'selectCharacter', id: c.id })}>
              {charName(c)}
            </button>
          ))}
          {!adding && <button className="folder-tab add" onClick={() => setAdding({ name: '', copy: false })}>+ New character</button>}
        </div>
      </div>
      {adding && (
        <form className="row gap wrap folder-form" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input autoFocus value={adding.name} placeholder="Character name" aria-label="New character name" onChange={(e) => setAdding({ ...adding, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') setAdding(null); }} />
          <label className="check small"><input type="checkbox" checked={adding.copy} onChange={(e) => setAdding({ ...adding, copy: e.target.checked })} /> Start from {charName(me)}’s stats</label>
          <button type="submit" className="small primary" disabled={!adding.name.trim()}>Add</button>
          <button type="button" className="small ghost" onClick={() => setAdding(null)}>Cancel</button>
        </form>
      )}
      <div className="row gap wrap char-fields">
        <label className="field"><span>School</span>
          <select value={me.school ?? ''} onChange={(e) => save({ ...me, school: (e.target.value || null) as School | null })}>
            <option value="">–</option>
            {SCHOOLS.map((s) => <option key={s} value={s}>{SCHOOL_INFO[s].label}</option>)}
          </select>
        </label>
        <label className="field"><span>Account <span className="hint">characters on one account share a Shared Bank</span></span>
          <input list="char-accounts" value={me.account ?? ''} placeholder="e.g. Main" onChange={(e) => save({ ...me, account: e.target.value || undefined })} />
          <datalist id="char-accounts">{accounts.map((a) => <option key={a} value={a} />)}</datalist>
        </label>
        <span className="hint grow">{others.length ? `Shares a Shared Bank with ${others.join(', ')}.` : state.characters.length > 1 ? 'No other character on this account.' : 'Add your other wizards to switch between their stats and track their pets and gear.'}</span>
        <button className="small ghost danger" disabled={state.characters.length < 2} title={state.characters.length < 2 ? 'You need at least one character' : undefined}
          onClick={() => { if (confirm(`Delete ${charName(me)} and their stats? Pets and gear on them stay, just without a character.`)) dispatch({ type: 'deleteCharacter', id: me.id }); }}>Delete character</button>
      </div>
    </section>
  );
}
