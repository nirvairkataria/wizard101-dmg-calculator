import { useEffect, useRef, useState } from 'react';
import { looksLikeCentral, parseCentral, type CentralParse } from '../data/centralParser';
import type { EnemyStats } from '../engine/types';

/**
 * The target's name box. Focusing it offers "Paste from Wizard101 Central"; pasting a creature's
 * infobox straight into it fills in the target as well.
 */
export function EnemyNameField({ value, onChange, onImport }: {
  value: string;
  onChange: (name: string) => void;
  /** Called with the parsed stats; the caller fills in the target (and saves it). */
  onImport: (enemy: EnemyStats, parse: CentralParse) => void;
}) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  return (
    <div className="name-field" ref={wrap}>
      <input
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text/plain');
          if (!looksLikeCentral(text)) return;
          const r = parseCentral(text);
          if (!r) return;
          e.preventDefault();
          setOpen(false);
          onImport(r.enemy, r);
        }}
        aria-label="Enemy name"
      />
      {open && !panel && (
        <ul className="search-options name-options" role="listbox">
          <li className="opt-wrap">
            <div className="opt" role="option" aria-selected onMouseDown={(e) => { e.preventDefault(); setOpen(false); setPanel(true); }}>
              <span className="opt-row"><span className="opt-name">📋 Paste from Wizard101 Central…</span><span className="opt-meta">fills health, block, resist, boost</span></span>
            </div>
          </li>
          <li className="opt-hint">Tip: you can also paste a creature&apos;s whole infobox straight into this box.</li>
        </ul>
      )}
      {panel && <PastePanel onClose={() => setPanel(false)} onImport={(en, r) => { onImport(en, r); setPanel(false); }} />}
    </div>
  );
}

function PastePanel({ onClose, onImport }: { onClose: () => void; onImport: (enemy: EnemyStats, parse: CentralParse) => void }) {
  const [text, setText] = useState('');
  const parsed = text.trim() ? parseCentral(text) : null;
  const usable = !!parsed && (parsed.filled.length > 0);
  const fromClipboard = async () => {
    try { setText(await navigator.clipboard.readText()); } catch { /* blocked: the user pastes by hand */ }
  };
  return (
    <div className="paste-panel">
      <div className="row gap wrap">
        <strong>Paste from Wizard101 Central</strong>
        <span className="hint">Open the creature&apos;s page, select from its name down to Location, copy, and paste here.</span>
      </div>
      <textarea autoFocus rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Belloq\nRank\t10 Boss\nHealth\t5,070\n…\nIncoming Boost\t25% to MythLifeDeath\nIncoming Resist\t80% to BalanceResistance'} />
      {parsed && (
        <p className={usable ? 'hint ok' : 'hint warn'}>
          {usable ? <>Found <b>{parsed.enemy.name}</b>: {parsed.filled.join(', ')}.</> : 'No health, block, resist or boost found in that text.'}
          {parsed.skipped.length > 0 && <> Not used: {parsed.skipped.join(', ')} (kept in notes).</>}
        </p>
      )}
      <div className="row gap">
        <button className="primary" disabled={!usable} onClick={() => parsed && onImport(parsed.enemy, parsed)}>Fill in &amp; save</button>
        <button className="ghost" onClick={fromClipboard} title="Read the clipboard (your browser may ask first)">Paste clipboard</button>
        <button className="ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
