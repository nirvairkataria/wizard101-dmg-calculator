import { CAST_SCHOOL_COLOR, SCHOOL_INFO } from '../data/schools';
import type { CardInfo, CardSchool } from '../data/cards';
import type { School } from '../engine/types';
import type { Pile } from '../engine/deck';
import { Icon } from './Icon';

export const schoolLabel = (s: CardSchool) => (s in SCHOOL_INFO ? SCHOOL_INFO[s as School].label : s === 'astral' ? 'Star' : 'Shadow');
const iconFor = (s: CardSchool) => (s === 'astral' ? 'star' : s);

/** A card drawn from its data: school colours and icon, pip cost, name, type and numbers. */
export function CardFace({ card, count, over, pile = 'main', left, onAdd, onRemove, onUse, useLabel = 'Use' }: {
  card: CardInfo; count?: number; over?: boolean;
  /** Which pile it's in: Treasure Cards and item cards get their own border and label. */
  pile?: Pile;
  /** Live mode: copies left this fight (the buttons then use and give back copies). */
  left?: number;
  onAdd?: () => void; onRemove?: () => void; onUse?: () => void; useLabel?: string;
}) {
  const live = left !== undefined;
  return (
    <div className={'w-card' + (over ? ' over' : '') + (pile !== 'main' ? ' ' + pile : '') + (card.missing ? ' missing' : '') + (live && left === 0 ? ' spent' : '')} style={{ ['--c' as string]: CAST_SCHOOL_COLOR[card.school] }}>
      <div className="w-card-top">
        <span className="w-pips" title={card.pips === null ? 'Pip cost not in the list' : `${card.pips} pips`}>{card.pips ?? '·'}</span>
        <span className="w-name" title={card.name}>{card.name}</span>
      </div>
      <div className="w-art">
        <span className="w-art-icon"><Icon name={iconFor(card.school)} size={32} title={schoolLabel(card.school)} /></span>
        {card.typeIcon && <><span className="w-art-sep" /><span className="w-art-icon"><Icon name={card.typeIcon} size={32} title={card.type} /></span></>}
      </div>
      <div className="w-type">{card.type}{pile === 'tc' ? ' · TC' : pile === 'item' ? ' · Item' : ''}</div>
      <div className="w-text">{card.lines.map((l, i) => <div key={i}>{l}</div>)}</div>
      {count !== undefined && (
        <div className="w-count">
          {onRemove && <button className="mini" onClick={onRemove} aria-label={live ? `Use a ${card.name}` : `Remove a ${card.name}`} title={live ? 'Mark a copy used' : 'Remove a copy from the deck'}>−</button>}
          {live ? <b className="w-left" title={`${left} of ${count} left this fight`}>{left}<small>/{count}</small></b> : <b className={over ? 'warn' : ''}>×{count}</b>}
          {onAdd && <button className="mini" onClick={onAdd} aria-label={live ? `Give back a ${card.name}` : `Add a ${card.name}`} title={live ? 'Give a copy back' : 'Add a copy to the deck'}>+</button>}
          {onUse && <button className="mini use" onClick={onUse} title={card.spell ? 'Load it in the damage calculator' : 'Put it on the board'}>{useLabel}</button>}
        </div>
      )}
    </div>
  );
}
