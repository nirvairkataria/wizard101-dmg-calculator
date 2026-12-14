import { useMemo, useState } from 'react';
import { cardCatalog, cardOf, sortCards, type CardInfo, type CardSchool } from '../data/cards';
import { CAST_SCHOOL_COLOR, SCHOOL_INFO } from '../data/schools';
import { addCard, allCards, checkDeck, copiesLeft, fromShareCode, newLoadout, toShareCode, total, type DeckCard, type DeckLoadout, type Pile } from '../engine/deck';
import { makeBuff } from '../engine/defaults';
import type { School } from '../engine/types';
import { useStore } from '../state/store';
import { draftFromSpell } from './SpellPanel';
import { CardFace, schoolLabel } from './CardFace';
import { LiveToggle } from './DeckInUse';
import { DeckStats } from './DeckStats';
import { SearchSelect, type Option } from './SearchSelect';
import { Num, SchoolIcon, SchoolSelect } from './common';



const PILE_LABEL: Record<Pile, string> = { main: 'Main deck', item: 'Item cards', tc: 'Treasure Cards' };

function Bars({ rows }: { rows: { label: React.ReactNode; n: number; color?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="bars">
      {rows.map((r, i) => (
        <div key={i} className="bar-row">
          <span className="bar-label">{r.label}</span>
          <span className="bar-track"><span className="bar-fill" style={{ width: `${(r.n / max) * 100}%`, background: r.color ?? 'var(--gold)' }} /></span>
          <span className="bar-n">{r.n}</span>
        </div>
      ))}
    </div>
  );
}

function Summary({ deck, info }: { deck: DeckLoadout; info: (c: DeckCard) => CardInfo }) {
  const cards = deck.main.map((c) => ({ c, i: info(c) }));
  const bySchool = new Map<CardSchool, number>();
  const byPips = new Map<string, number>();
  const byType = new Map<string, number>();
  for (const { c, i } of cards) {
    bySchool.set(i.school, (bySchool.get(i.school) ?? 0) + c.count);
    const p = i.pips === null ? '?' : String(i.pips);
    byPips.set(p, (byPips.get(p) ?? 0) + c.count);
    const t = i.type.split(' · ')[0];
    byType.set(t, (byType.get(t) ?? 0) + c.count);
  }
  const pipOrder = (k: string) => (k === '?' ? -1 : k === 'X' ? 99 : Number(k));
  if (!cards.length) return null;
  return (
    <section className="card deck-summary">
      <h2>Main deck at a glance</h2>
      <div className="summary-grid">
        <div>
          <h4>Schools</h4>
          <Bars rows={[...bySchool].sort((a, b) => b[1] - a[1]).map(([s, n]) => ({ label: <><SchoolIcon school={s} size={14} /> {schoolLabel(s)}</>, n, color: CAST_SCHOOL_COLOR[s] }))} />
        </div>
        <div>
          <h4>Pip cost</h4>
          <Bars rows={[...byPips].sort((a, b) => pipOrder(a[0]) - pipOrder(b[0])).map(([p, n]) => ({ label: p === '?' ? 'unknown' : `${p} pip${p === '1' ? '' : 's'}`, n }))} />
        </div>
        <div>
          <h4>Card types</h4>
          <Bars rows={[...byType].sort((a, b) => b[1] - a[1]).map(([t, n]) => ({ label: t, n }))} />
        </div>
      </div>
    </section>
  );
}

export function DeckPage({ onUse }: { onUse: () => void }) {
  const { state, dispatch } = useStore();
  const deck = state.decks.find((d) => d.id === state.activeDeck) ?? state.decks[0] ?? null;
  const [pile, setPile] = useState<Pile>('main');
  const [shareOpen, setShareOpen] = useState<null | 'copy' | 'import'>(null);
  const [importText, setImportText] = useState('');
  const [newSchool, setNewSchool] = useState<School>('fire');

  const catalog = useMemo(() => cardCatalog(state.customSpells), [state.customSpells]);
  const byKey = useMemo(() => new Map(catalog.map((c) => [c.key, c])), [catalog]);
  const info = (c: DeckCard) => cardOf(c, byKey);

  const options: Option<CardInfo>[] = useMemo(() => catalog.map((c) => ({
    key: c.key,
    label: c.name,
    group: c.custom ? 'My spells' : c.buff ? `${c.type}s` : schoolLabel(c.school),
    search: `${c.school} ${schoolLabel(c.school)} ${c.type} ${c.spell?.aliases?.join(' ') ?? ''} ${c.buff?.aliases?.join(' ') ?? ''}`,
    value: c,
    render: (
      <span className="opt-row">
        <SchoolIcon school={c.school} size={16} />
        <span className="opt-name">{c.name}</span>
        <span className="opt-meta">{c.pips !== null ? `${c.pips} pips · ` : ''}{c.type} · {c.lines[0] ?? ''}</span>
      </span>
    ),
  })), [catalog]);

  const save = (d: DeckLoadout) => dispatch({ type: 'saveDeck', deck: d });
  const create = (d: DeckLoadout) => dispatch({ type: 'saveDeck', deck: d, activate: true });

  if (!deck) {
    return (
      <div className="page">
        <section className="card deck-empty">
          <h2>Deck builder</h2>
          <p className="hint">Build deck loadouts: your main deck and Treasure Cards, checked against your deck's limits. Cards you put in a loadout show up as one-click picks in the damage calculator.</p>
          <div className="row gap">
            <label className="field inline"><span>Your school</span><SchoolSelect value={newSchool} onChange={setNewSchool} /></label>
            <button className="primary" onClick={() => create(newLoadout(newSchool, `${SCHOOL_INFO[newSchool].label} deck`))}>Create a loadout</button>
            <button className="ghost" onClick={() => setShareOpen('import')}>Import a share code</button>
          </div>
          {shareOpen === 'import' && <ImportBox text={importText} setText={setImportText} onImport={(d) => { create(d); setShareOpen(null); setImportText(''); }} />}
        </section>
      </div>
    );
  }

  const inUse = state.deckInUse === deck.id;
  // Live view: copies left this fight; the buttons use and give back copies instead of editing the deck.
  const live = inUse && state.deckLive;
  const check = checkDeck(deck, (c) => info(c).school, (c) => info(c).name);
  const pick = (c: CardInfo, to: Pile = pile) => save({ ...deck, [to]: addCard(deck[to], { key: c.key, ...(c.custom && !c.spell ? { name: c.name, school: c.school, pips: c.pips } : {}) }) });
  const bump = (to: Pile, c: DeckCard, n: number) => save({ ...deck, [to]: addCard(deck[to], c, n) });
  const use = (c: CardInfo, to: Pile) => {
    if (c.spell) dispatch({ type: 'draft', draft: draftFromSpell(c.spell) });
    else if (c.buff) dispatch({ type: 'addBuff', buff: makeBuff(c.buff, to === 'main' ? 'deck' : to, state.settings), fromDeck: inUse });
    else return;
    onUse();
  };
  const custom = (q: string): Option<CardInfo>[] => (q.trim().length < 2 ? [] : [{
    key: 'custom-new',
    label: `Add “${q.trim()}” as a card`,
    group: 'Not in the list',
    pinnedGroup: true,
    value: { key: 'custom:' + Math.random().toString(36).slice(2, 9), name: q.trim(), school: deck.school, pips: null, type: 'Card', lines: [], custom: true },
    render: <span className="opt-row custom-opt"><span className="opt-name">Add “{q.trim()}” as a {SCHOOL_INFO[deck.school].label} card</span></span>,
  }]);

  const pileView = (to: Pile) => {
    const list = sortCards(deck[to].map(info), deck.school).map((i) => ({ i, c: deck[to].find((x) => x.key === i.key)! }));
    const n = total(deck[to]);
    // Item cards come with your gear: no deck limit applies to them.
    const max = to === 'main' ? deck.limits.size : to === 'tc' ? deck.limits.tcSlots : null;
    const leftN = deck[to].reduce((sum, x) => sum + copiesLeft(deck, state.battle.deckUsed, to, x.key), 0);
    const empty = {
      main: 'No cards yet. Search above to add some.',
      item: 'No item cards. Add the cards your gear, wand, jewels, mount and pet give you (switch "Add to" to Item cards): they\u2019re shuffled into your main deck in battle, so they change the draw odds.',
      tc: 'No Treasure Cards. Switch "Add to" to Treasure Cards to add some.',
    }[to];
    return (
      <div className="pile">
        <div className="pile-head">
          <h3>{PILE_LABEL[to]}{to === 'item' && <span className="hint"> from your gear, drawn with the main deck</span>}</h3>
          <span className={'pile-count' + (max !== null && n > max ? ' warn' : '')}>{live ? `${leftN} left of ` : ''}{n}{max !== null ? ` / ${max}` : ''}</span>
          {max !== null && <span className="pile-meter"><span style={{ width: `${Math.min(100, (n / Math.max(1, max)) * 100)}%` }} className={n > max ? 'warn' : ''} /></span>}
          {list.length > 0 && <button className="ghost small" onClick={() => confirm(`Empty the ${PILE_LABEL[to].toLowerCase()}?`) && save({ ...deck, [to]: [] })}>Empty</button>}
        </div>
        {list.length === 0 ? <p className="empty">{empty}</p> : (
          <div className="card-grid">
            {list.map(({ i, c }) => (
              <CardFace key={c.key} card={i} count={c.count} pile={to} over={to === 'main' && check.over.has(c.key)}
                left={live ? copiesLeft(deck, state.battle.deckUsed, to, c.key) : undefined}
                onAdd={() => (live ? dispatch({ type: 'spendCard', pile: to, key: c.key, n: -1 }) : bump(to, c, 1))}
                onRemove={() => (live ? dispatch({ type: 'spendCard', pile: to, key: c.key, n: 1 }) : bump(to, c, -1))}
                onUse={i.spell || i.buff ? () => use(i, to) : undefined} />
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="page deck-page">
      <div className="deck-grid">
        <aside className="card deck-list">
          <h2>Loadouts</h2>
          <ul>
            {state.decks.map((d) => (
              <li key={d.id}>
                <button className={'deck-item' + (d.id === deck.id ? ' on' : '')} onClick={() => dispatch({ type: 'activeDeck', id: d.id })}>
                  <SchoolIcon school={d.school} size={18} />
                  <span className="deck-item-name">{d.name}</span>
                  <span className="deck-item-n">{total(d.main)}/{d.limits.size}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="deck-new">
            <SchoolSelect value={newSchool} onChange={setNewSchool} />
            <button onClick={() => create(newLoadout(newSchool, `${SCHOOL_INFO[newSchool].label} deck`))}>+ New</button>
          </div>
          <button className="ghost small" onClick={() => setShareOpen(shareOpen === 'import' ? null : 'import')}>Import a share code</button>
          {shareOpen === 'import' && <ImportBox text={importText} setText={setImportText} onImport={(d) => { create(d); setShareOpen(null); setImportText(''); }} />}
        </aside>

        <div className="col">
          <section className="card">
            <div className="card-head">
              <input className="deck-name" value={deck.name} aria-label="Loadout name" onChange={(e) => save({ ...deck, name: e.target.value })} />
              <div className="row gap">
                <button className={inUse ? 'in-use' : ''} onClick={() => dispatch({ type: 'deckInUse', id: inUse ? null : deck.id })} title="The deck you're fighting with: shown under the calculator and listed first in its searches">{inUse ? '✓ In use' : 'Use in calculator'}</button>
                {inUse && <LiveToggle />}
                <button className="ghost" onClick={() => create({ ...deck, id: newLoadout(deck.school).id, name: deck.name + ' (copy)' })}>Duplicate</button>
                <button className="ghost" onClick={() => setShareOpen(shareOpen === 'copy' ? null : 'copy')}>Share code</button>
                <button className="ghost danger" onClick={() => confirm(`Delete the loadout "${deck.name}"?`) && dispatch({ type: 'deleteDeck', id: deck.id })}>Delete</button>
              </div>
            </div>
            {shareOpen === 'copy' && <ShareBox deck={deck} />}

            <div className="row gap wrap deck-limits">
              <label className="field inline"><span>School</span><SchoolSelect value={deck.school} onChange={(school) => save({ ...deck, school })} /></label>
              <label className="field inline" title="Total cards in the main deck"><span>Deck size</span><Num value={deck.limits.size} min={0} width={56} onChange={(size) => save({ ...deck, limits: { ...deck.limits, size } })} /></label>
              <label className="field inline" title={`Copies of one ${SCHOOL_INFO[deck.school].label} spell`}><span>Max school copies</span><Num value={deck.limits.maxSchoolCopies} min={0} width={48} onChange={(maxSchoolCopies) => save({ ...deck, limits: { ...deck.limits, maxSchoolCopies } })} /></label>
              <label className="field inline" title="Copies of one spell from any other school"><span>Max copies</span><Num value={deck.limits.maxCopies} min={0} width={48} onChange={(maxCopies) => save({ ...deck, limits: { ...deck.limits, maxCopies } })} /></label>
              <label className="field inline" title="Treasure Card side deck"><span>Treasure Cards</span><Num value={deck.limits.tcSlots} min={0} width={56} onChange={(tcSlots) => save({ ...deck, limits: { ...deck.limits, tcSlots } })} /></label>
            </div>
            <p className="hint">Copy the numbers from your deck's tooltip in game. Spells of your school use the school copy limit; every other spell uses Max copies.</p>
            {live && <p className="hint live-note">Live: showing the copies left this fight. − marks a copy used, + gives one back. Turn Live off to edit the deck itself.</p>}
            {check.problems.length > 0 && <ul className="deck-problems">{check.problems.map((p, i) => <li key={i}>⚠ {p}</li>)}</ul>}

            <div className="deck-add">
              <div className="seg" role="group" aria-label="Add to">
                <button className={pile === 'main' ? 'on' : ''} onClick={() => setPile('main')}>Main deck</button>
                <button className={pile === 'item' ? 'on' : ''} onClick={() => setPile('item')} title="Cards your gear, wand, jewels, mount and pet give you">Item cards</button>
                <button className={pile === 'tc' ? 'on' : ''} onClick={() => setPile('tc')}>Treasure Cards</button>
              </div>
              <div className="grow">
                <SearchSelect options={options} extraOptions={custom} onSelect={(c) => pick(c)} placeholder={`Add a card to the ${PILE_LABEL[pile].replace('Main', 'main')}… (e.g. tempest, stormblade, tower shield)`} />
              </div>
            </div>
            {pileView('main')}
            {(deck.item.length > 0 || pile === 'item') && pileView('item')}
            {pileView('tc')}

            <label className="field notes"><span>Notes</span><input value={deck.notes ?? ''} placeholder="e.g. for Darkmoor, gear set, strategy" onChange={(e) => save({ ...deck, notes: e.target.value || undefined })} /></label>
          </section>
          {allCards(deck).length > 0 && <section className="card"><DeckStats deck={deck} live={live} /></section>}
          <Summary deck={deck} info={info} />
        </div>
      </div>
    </div>
  );
}

function ShareBox({ deck }: { deck: DeckLoadout }) {
  const code = toShareCode(deck);
  const [copied, setCopied] = useState(false);
  return (
    <div className="share-box">
      <p className="hint">Send this code to a friend: they paste it into "Import a share code" in their Deck builder.</p>
      <textarea readOnly value={code} rows={3} onFocus={(e) => e.target.select()} aria-label="Share code" />
      <button onClick={() => navigator.clipboard?.writeText(code).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</button>
    </div>
  );
}

function ImportBox({ text, setText, onImport }: { text: string; setText: (s: string) => void; onImport: (d: DeckLoadout) => void }) {
  const parsed = text.trim() ? fromShareCode(text) : null;
  return (
    <div className="share-box">
      <textarea value={text} rows={3} placeholder="Paste a share code" aria-label="Share code to import" onChange={(e) => setText(e.target.value)} />
      {text.trim() && !parsed && <p className="hint warn">That doesn't look like a share code.</p>}
      <button disabled={!parsed} onClick={() => parsed && onImport(parsed)}>{parsed ? `Import “${parsed.name}”` : 'Import'}</button>
    </div>
  );
}

