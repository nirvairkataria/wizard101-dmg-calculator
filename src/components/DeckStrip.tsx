import { BUFF_BY_ID } from '../data/buffs';
import { CAST_SCHOOL_COLOR } from '../data/schools';
import { SPELLS } from '../data/spells';
import type { BuffDef, SpellDef } from '../engine/types';
import { useStore } from '../state/store';
import { SchoolIcon } from './common';

/**
 * One-click picks from the active deck loadout: its spells above the spell search, its buffs above
 * the buff search. Cards only in the Treasure Card pile are marked TC (and buffs go on as TC copies).
 */
export function DeckStrip(props: { spells: (sp: SpellDef) => void } | { buffs: (def: BuffDef, tc: boolean) => void }) {
  const { state, dispatch } = useStore();
  const deck = state.decks.find((d) => d.id === state.activeDeck);
  if (!deck || state.decks.length === 0) return null;
  const inMain = new Set(deck.main.map((c) => c.key));
  const keys = [...new Set([...deck.main, ...deck.tc].map((c) => c.key))];
  const spellById = new Map([...state.customSpells, ...SPELLS].map((s) => [s.id, s]));

  const items = keys.flatMap((key) => {
    const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    const tc = !inMain.has(key);
    if ('spells' in props && kind === 'spell') {
      const sp = spellById.get(id);
      return sp ? [{ key, name: sp.variant ? `${sp.name} (${sp.variant})` : sp.name, school: sp.school, tc, pick: () => props.spells(sp) }] : [];
    }
    if ('buffs' in props && kind === 'buff') {
      const def = BUFF_BY_ID[id];
      return def ? [{ key, name: def.name, school: def.castSchool, tc, pick: () => props.buffs(def, tc) }] : [];
    }
    return [];
  });
  if (!items.length) return null;

  return (
    <div className="deck-strip" aria-label={`From ${deck.name}`}>
      <select className="deck-strip-pick" value={deck.id} title="Deck loadout" onChange={(e) => dispatch({ type: 'activeDeck', id: e.target.value })}>
        {state.decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
      {items.map((it) => (
        <button key={it.key} className="chip" style={{ ['--c' as string]: CAST_SCHOOL_COLOR[it.school] }} onClick={it.pick} title={it.tc ? 'Treasure Card' : 'From your main deck'}>
          <SchoolIcon school={it.school} size={13} /> {it.name}{it.tc && <span className="tc-mark">TC</span>}
        </button>
      ))}
    </div>
  );
}
