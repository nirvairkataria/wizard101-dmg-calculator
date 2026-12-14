import { useMemo, useState } from 'react';
import { cardCatalog, cardOf, sortCards, type CardInfo } from '../data/cards';
import { allCards, PILES, type DeckLoadout, type Pile } from '../engine/deck';
import { drawCounts, HAND_SIZE, oddsFor, pileCounts, situation, type DrawSituation, type PileCount } from '../engine/draws';
import { useStore } from '../state/store';
import { Icon } from './Icon';
import { SchoolIcon } from './common';

const pct = (p: number) => (p <= 0 ? '0%' : p >= 1 ? '100%' : p < 0.1 ? `${(p * 100).toFixed(1)}%` : `${Math.round(p * 100)}%`);

function Chance({ p }: { p: number }) {
  return (
    <span className="chance">
      <span className="chance-bar"><span style={{ width: pct(p) }} /></span>
      <b>{pct(p)}</b>
    </span>
  );
}

/**
 * Draw odds for a loadout: the opening hand (7 random cards from the main deck), each refill, and
 * each Treasure Card Draw. With `live`, it follows this fight: mark cards drawn into your hand,
 * cast, discarded or fizzled, and the odds are worked out from the cards you haven't seen.
 */
export function DeckStats({ deck, live }: { deck: DeckLoadout; live: boolean }) {
  const { state, dispatch } = useStore();
  const [tcDraws, setTcDraws] = useState(1);
  const [byCard, setByCard] = useState(true);
  const catalog = useMemo(() => cardCatalog(state.customSpells), [state.customSpells]);
  const byKey = useMemo(() => new Map(catalog.map((c) => [c.key, c])), [catalog]);
  const used = live ? state.battle.deckUsed : undefined;
  const hand = live ? state.battle.deckHand : undefined;
  const s = situation(deck, used, hand);
  const open = state.deckStats;
  const info = (pile: Pile, k: string) => cardOf({ key: k, count: 0, ...deck[pile].find((c) => c.key === k) }, byKey);

  return (
    <section className={'deck-stats' + (open ? '' : ' closed')}>
      <div className="deck-stats-head">
        <button className="link-btn" onClick={() => dispatch({ type: 'deckStats', on: !open })} aria-expanded={open}>
          {open ? '▾' : '▸'} Draw odds
        </button>
        {open && (
          <div className="row gap wrap">
            <div className="seg small-seg" role="group" aria-label="Show odds">
              <button className={byCard ? 'on' : ''} onClick={() => setByCard(true)}>By card</button>
              <button className={byCard ? '' : 'on'} onClick={() => setByCard(false)}>By type</button>
            </div>
            {live && s.inHand > 0 && <button className="ghost small" onClick={() => dispatch({ type: 'clearHand' })}>Clear hand</button>}
          </div>
        )}
      </div>
      {open && (
        <>
          <p className="hint">
            {live ? <>Live for this fight: mark cards <b>drawn</b> into your hand, then <b>cast</b>, <b>discarded</b> or <b>fizzled</b>. Casting from the calculator counts too. Odds come from the cards you haven&rsquo;t seen yet.</>
              : <>For a fresh fight. Turn on <b>Live</b> (with this deck in use) to follow a fight card by card.</>}
            {' '}The draw rules are from player research; KingsIsle hasn&rsquo;t published them.
          </p>
          {(deck.main.length > 0 || deck.item.length > 0) && (
            <PileStats deck={deck} from="draw" s={s} counts={drawCounts(deck, used, hand)} live={live} byCard={byCard} info={info} tcDraws={tcDraws} />
          )}
          {deck.tc.length > 0 && (
            <PileStats deck={deck} from="tc" s={s} counts={pileCounts(deck, 'tc', used, hand)} live={live} byCard={byCard} info={info} tcDraws={tcDraws} setTcDraws={setTcDraws} />
          )}
          {!allCards(deck).length && <p className="empty">Add cards to see the odds.</p>}
        </>
      )}
    </section>
  );
}

function PileStats({ deck, from, s, counts, live, byCard, info, tcDraws, setTcDraws }: {
  deck: DeckLoadout; from: 'draw' | 'tc'; s: DrawSituation; counts: PileCount[]; live: boolean; byCard: boolean;
  info: (pile: Pile, key: string) => CardInfo; tcDraws: number; setTcDraws?: (n: number) => void;
}) {
  const { dispatch } = useStore();
  const main = from === 'draw';
  // Rows in deck order (your school first, then pips); a gear copy right after the deck copy.
  const order = new Map(sortCards([...new Map(counts.map((n) => [n.key, info(n.pile, n.key)])).values()], deck.school).map((c, i) => [c.key, i]));
  const rows = counts.map((n) => ({ n, c: info(n.pile, n.key) })).sort((a, b) => order.get(a.n.key)! - order.get(b.n.key)! || PILES.indexOf(a.n.pile) - PILES.indexOf(b.n.pile));
  const items = counts.filter((n) => n.pile === 'item').reduce((sum, n) => sum + n.have, 0);

  // Group by card type (Damage, Blade, Trap ...), largest first.
  const types = new Map<string, { icon?: CardInfo['typeIcon']; ids: Set<string> }>();
  for (const { n, c } of rows) {
    const t = c.type.split(' · ')[0];
    if (!types.has(t)) types.set(t, { icon: c.typeIcon, ids: new Set() });
    types.get(t)!.ids.add(n.id);
  }
  const typeRows = [...types].map(([t, g]) => ({ t, icon: g.icon, o: oddsFor(counts, g.ids, from, s, tcDraws) })).sort((a, b) => b.o.left - a.o.left);
  const pileLeft = main ? s.mainLeft : s.tcLeft;

  const heading = main
    ? (s.opening ? `Opening hand: ${Math.min(HAND_SIZE, s.mainLeft)} cards drawn at random from ${s.mainLeft}`
      : s.refill > 0 ? `Next refill: ${s.refill} card${s.refill === 1 ? '' : 's'} from the ${s.mainLeft} left (${s.inHand} in hand)`
        : s.mainLeft === 0 ? 'Your main deck is empty' : `Hand full (${s.inHand}/7): no draw until you cast or discard`)
    : `Each Draw takes 1 of the ${s.tcLeft} Treasure Cards left at random`;

  const nextLabel = main ? (s.opening ? 'In opening hand' : 'In next refill') : 'Per Draw';
  const extraLabel = main ? 'Expected copies' : (
    <>Within <select value={tcDraws} onChange={(e) => setTcDraws?.(Number(e.target.value))} aria-label="Treasure Card draws">{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}</select> draw{tcDraws === 1 ? '' : 's'}</>
  );

  return (
    <div className="pile-stats">
      <h4>{main ? (items ? 'Main deck + item cards' : 'Main deck') : 'Treasure Cards'} <span className="hint">{heading}</span></h4>
      {main && items > 0 && <p className="hint">Your {items} item card{items === 1 ? '' : 's'} from gear are shuffled in with the main deck and drawn the same way.</p>}
      {!main && <p className="hint">The Draw button only works with a free slot in your 7-card hand, so you usually discard first. A Treasure Card that fizzles goes back to the side deck.</p>}
      <table className="odds-table">
        <thead>
          <tr><th>{byCard ? 'Card' : 'Type'}</th><th title="Copies you haven't drawn or used">Left</th>{live && byCard && <th>In hand</th>}<th>{nextLabel}</th><th>{extraLabel}</th>{live && byCard && <th />}</tr>
        </thead>
        <tbody>
          {!byCard && typeRows.map(({ t, icon, o }) => (
            <tr key={t}>
              <td><span className="odds-name">{icon && <Icon name={icon} size={16} />} {t}</span></td>
              <td>{o.left}<span className="muted">/{pileLeft}</span></td>
              <td><Chance p={o.next} /></td>
              <td>{main ? o.extra.toFixed(2) : <Chance p={o.extra} />}</td>
            </tr>
          ))}
          {byCard && rows.map(({ n, c }) => {
            const pile = n.pile;
            const o = oddsFor(counts, new Set([n.id]), from, s, tcDraws);
            return (
              <tr key={n.id} className={n.unseen === 0 && n.inHand === 0 ? 'gone' : ''}>
                <td><span className="odds-name"><SchoolIcon school={c.school} size={14} />{c.typeIcon && <Icon name={c.typeIcon} size={14} />} {c.name}{pile === 'item' && <span className="item-tag" title="Item card from your gear">item</span>}</span></td>
                <td>{n.unseen}<span className="muted">/{n.have}</span></td>
                {live && (
                  <td className="hand-cell">
                    <button className="mini" disabled={!n.inHand} onClick={() => dispatch({ type: 'deckDraw', pile, key: c.key, n: -1 })} aria-label={`Take a ${c.name} out of your hand`}>−</button>
                    <b>{n.inHand}</b>
                    <button className="mini" disabled={!n.unseen || s.inHand >= HAND_SIZE} onClick={() => dispatch({ type: 'deckDraw', pile, key: c.key, n: 1 })} aria-label={`Drew a ${c.name}`} title="Drew one">+</button>
                  </td>
                )}
                <td><Chance p={o.next} /></td>
                <td>{main ? o.extra.toFixed(2) : <Chance p={o.extra} />}</td>
                {live && (
                  <td className="play-cell">
                    <button className="mini" disabled={!n.inHand && !n.unseen} onClick={() => dispatch({ type: 'deckPlay', pile, key: c.key, how: 'cast' })} title="Cast it (used up)">Cast</button>
                    <button className="mini" disabled={!n.inHand && !n.unseen} onClick={() => dispatch({ type: 'deckPlay', pile, key: c.key, how: 'discard' })} title="Discarded (used up)">Discard</button>
                    {pile === 'tc' && <button className="mini" disabled={!n.inHand} onClick={() => dispatch({ type: 'deckPlay', pile, key: c.key, how: 'fizzle' })} title="Fizzled: back to the side deck">Fizzled</button>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
