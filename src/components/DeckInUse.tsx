import { useMemo, type ReactNode } from 'react';
import { cardCatalog, cardOf, sortCards, type CardInfo } from '../data/cards';
import { allCards, copiesLeft, PILES, total, type DeckLoadout, type Pile } from '../engine/deck';
import { makeBuff } from '../engine/defaults';
import { deckInUse, useStore } from '../state/store';
import type { Option } from './SearchSelect';
import { CardFace } from './CardFace';
import { DeckStats } from './DeckStats';
import { draftFromSpell } from './SpellPanel';

/** The deck in use, its cards, and the copies left this fight. */
export function useDeckInUse() {
  const { state } = useStore();
  const deck = deckInUse(state);
  const catalog = useMemo(() => cardCatalog(state.customSpells), [state.customSpells]);
  const byKey = useMemo(() => new Map(catalog.map((c) => [c.key, c])), [catalog]);
  const used = state.battle.deckUsed;
  return {
    deck,
    live: state.deckLive,
    info: (key: string, d: DeckLoadout = deck!) => cardOf(allCards(d).find((c) => c.key === key) ?? { key, count: 0 }, byKey),
    /** Copies left in both piles (null without a deck in use). */
    left: (key: string) => (deck ? PILES.reduce((n, p) => n + copiesLeft(deck, used, p, key), 0) : null),
    /** Copies in both piles. */
    have: (key: string) => (deck ? allCards(deck).filter((c) => c.key === key).reduce((n, c) => n + c.count, 0) : 0),
    keys: deck ? [...new Set(allCards(deck).map((c) => c.key))] : [],
  };
}

/** Search options for the deck's cards, listed first while the search box is empty. */
export function useDeckLead<T>(kind: 'spell' | 'buff', valueOf: (c: CardInfo) => T | undefined, render: (c: CardInfo) => ReactNode): Option<T>[] {
  const { deck, live, info, left, have, keys } = useDeckInUse();
  if (!deck) return [];
  return sortCards(keys.filter((k) => k.startsWith(kind + ':')).map((k) => info(k)), deck.school).flatMap((c) => {
    const k = c.key;
    const v = valueOf(c);
    if (v === undefined) return [];
    const n = live ? `${left(k)} / ${have(k)} left` : `×${have(k)}`;
    return [{ key: 'deck:' + k, label: c.name, group: `In your deck: ${deck.name}`, value: v, render: <span className={'deck-lead' + (live && left(k) === 0 ? ' spent' : '')}>{render(c)}<span className="deck-lead-n">{n}</span></span> }];
  });
}

/** Under the calculator: pick the deck you're fighting with and see it (whole, or copies left this fight). */
export function DeckInUsePanel({ onEdit }: { onEdit?: () => void }) {
  const { state, dispatch } = useStore();
  const { deck, live, info } = useDeckInUse();
  const used = state.battle.deckUsed;

  const use = (c: CardInfo, pile: Pile) => {
    if (c.spell) dispatch({ type: 'draft', draft: draftFromSpell(c.spell) });
    else if (c.buff) dispatch({ type: 'addBuff', buff: makeBuff(c.buff, pile === 'main' ? 'deck' : pile, state.settings), fromDeck: true });
  };

  const pileView = (pile: Pile) => {
    if (!deck || !deck[pile].length) return null;
    const cards = sortCards(deck[pile].map((c) => info(c.key)), deck.school);
    const n = total(deck[pile]);
    const leftN = deck[pile].reduce((sum, c) => sum + copiesLeft(deck, used, pile, c.key), 0);
    return (
      <div className="pile">
        <div className="pile-head">
          <h3>{{ main: 'Main deck', item: 'Item cards', tc: 'Treasure Cards' }[pile]}</h3>
          <span className="pile-count">{live ? `${leftN} / ${n} left` : n}</span>
        </div>
        <div className="card-grid compact">
          {cards.map((c) => {
            const count = deck[pile].find((x) => x.key === c.key)!.count;
            const left = copiesLeft(deck, used, pile, c.key);
            return (
              <CardFace key={c.key} card={c} count={count} pile={pile} left={live ? left : undefined}
                onAdd={live ? () => dispatch({ type: 'spendCard', pile, key: c.key, n: -1 }) : undefined}
                onRemove={live ? () => dispatch({ type: 'spendCard', pile, key: c.key, n: 1 }) : undefined}
                onUse={c.spell || c.buff ? () => use(c, pile) : undefined}
                useLabel={c.spell ? 'Load' : 'Add'} />
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <section className="card deck-in-use">
      <div className="card-head">
        <h2>Deck in use</h2>
        <div className="row gap wrap">
          <select value={deck?.id ?? ''} aria-label="Deck in use" onChange={(e) => dispatch({ type: 'deckInUse', id: e.target.value || null })}>
            <option value="">No deck</option>
            {state.decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          {deck && <LiveToggle />}
          {deck && live && <button className="ghost small" onClick={() => dispatch({ type: 'refillDeck' })} title="Put every used card back">Refill</button>}
          {onEdit && <button className="ghost small" onClick={onEdit}>{state.decks.length ? 'Edit decks' : 'Build a deck'}</button>}
        </div>
      </div>
      {!deck ? (
        <p className="empty">{state.decks.length ? 'Pick the deck you’re fighting with: its cards are listed first in the spell and buff searches, and Live mode counts the copies you use.' : 'No deck loadouts yet. Build one in the Deck builder tab.'}</p>
      ) : (
        <>
          <p className="hint">
            {live
              ? 'Live: casting a spell from this deck, or adding one of its buffs here or from the top of the buff search, uses a copy. Undo gives it back and New fight refills the deck. Use − / + to correct a count.'
              : 'The whole deck as saved. Turn on Live to see the copies left this fight.'}
          </p>
          {pileView('main')}
          {pileView('item')}
          {pileView('tc')}
          {!allCards(deck).length ? <p className="empty">This loadout has no cards yet.</p> : <DeckStats deck={deck} live={live} />}
        </>
      )}
    </section>
  );
}

export function LiveToggle() {
  const { state, dispatch } = useStore();
  return (
    <label className={'live-toggle' + (state.deckLive ? ' on' : '')} title="Show the copies left this fight">
      <input type="checkbox" checked={state.deckLive} onChange={(e) => dispatch({ type: 'deckLive', on: e.target.checked })} /> Live
    </label>
  );
}

