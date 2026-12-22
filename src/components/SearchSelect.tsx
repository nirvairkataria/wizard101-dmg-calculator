import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export interface Option<T> {
  key: string;
  label: string;
  /** Extra text matched by the search (aliases, school, category ...). */
  search?: string;
  group?: string;
  value: T;
  render?: ReactNode;
  /** Show the group header even while searching (for the "add custom" entries). */
  pinnedGroup?: boolean;
}

/** Searchable dropdown (combobox) with keyboard navigation. */
export function SearchSelect<T>({ options, leadOptions, extraOptions, onSelect, placeholder, clearOnSelect = true, autoFocus, limit, renderOption, onOpen, emptyText }: {
  options: Option<T>[];
  /** Listed first while nothing is typed (e.g. the cards in your deck); hidden once you search. */
  leadOptions?: Option<T>[];
  /** Options built from the typed text (e.g. "add this as a custom buff"), listed after the matches. */
  extraOptions?: (query: string) => Option<T>[];
  onSelect: (v: T, option: Option<T>) => void;
  placeholder?: string;
  clearOnSelect?: boolean;
  autoFocus?: boolean;
  /** Show at most this many matches (for very long lists). */
  limit?: number;
  /** Draws an option that has no render of its own (cheaper than building thousands up front). */
  renderOption?: (o: Option<T>) => ReactNode;
  /** Called when the list opens (e.g. to load the options). */
  onOpen?: () => void;
  emptyText?: string;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const filtered = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return leadOptions?.length ? [...leadOptions, ...options] : options;
    const whole = terms.join(' ');
    const rank = (label: string) => {
      const l = label.toLowerCase();
      return l === whole ? 0 : l.startsWith(whole) ? 1 : l.startsWith(terms[0]) ? 2 : 3;
    };
    const matches = options
      .filter((o) => {
        const hay = `${o.label} ${o.search ?? ''} ${o.group ?? ''}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      // Exact name first, then names starting with the first word, then the rest (stable within each).
      .sort((a, b) => rank(a.label) - rank(b.label));
    return [...matches, ...(extraOptions?.(q) ?? [])];
  }, [q, options, leadOptions, extraOptions]);

  const shown = limit && filtered.length > limit ? filtered.slice(0, limit) : filtered;
  const more = filtered.length - shown.length;
  useEffect(() => setActive(0), [q]);
  useEffect(() => { if (open) onOpen?.(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const choose = (o: Option<T>) => {
    onSelect(o.value, o);
    if (clearOnSelect) setQ(''); else setQ(o.label);
    setOpen(false);
  };

  let lastGroup: string | undefined;
  return (
    <div className="search-select" ref={wrap}>
      <input
        type="search"
        value={q}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onFocus={() => setOpen(true)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, shown.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
          else if (e.key === 'Enter' && open && shown[active]) { e.preventDefault(); choose(shown[active]); }
          else if (e.key === 'Escape') setOpen(false);
        }}
        role="combobox"
        aria-expanded={open}
      />
      {open && (
        <ul className="search-options" ref={list} role="listbox">
          {shown.length === 0 && <li className="empty">{emptyText ?? 'No matches'}</li>}
          {shown.map((o, i) => {
            const header = o.group && o.group !== lastGroup && (!q || o.pinnedGroup) ? o.group : null;
            lastGroup = o.group;
            return (
              <li key={o.key} className="opt-wrap">
                {header && <div className="opt-group">{header}</div>}
                <div
                  data-i={i}
                  className={'opt' + (i === active ? ' active' : '')}
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => { e.preventDefault(); choose(o); }}
                >
                  {o.render ?? renderOption?.(o) ?? o.label}
                </div>
              </li>
            );
          })}
          {more > 0 && <li className="empty">{more.toLocaleString()} more: keep typing to narrow it down</li>}
        </ul>
      )}
    </div>
  );
}
