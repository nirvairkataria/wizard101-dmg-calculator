import { lazy, Suspense, useEffect, useState } from 'react';
import { CalculatorPage } from './components/CalculatorPage';
import { PlayerStatsPanel } from './components/PlayerStatsPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { Icon } from './components/Icon';
import { DeckPage } from './components/DeckPage';
import { CharacterSwitch } from './components/Characters';
import { SyncBadge } from './components/BackupPanel';
import { SyncProvider } from './sync/SyncProvider';

// The pet lists are big: load them when the tab opens.
const PetsPage = lazy(() => import('./components/pets/PetsPage'));
const GearPage = lazy(() => import('./components/gear/GearPage'));
const TreasureCardsPage = lazy(() => import('./components/tc/TreasureCardsPage'));
const GardenPage = lazy(() => import('./components/garden/GardenPage'));

type Tab = 'calc' | 'stats' | 'settings' | 'deck' | 'pets' | 'gear' | 'tc' | 'garden';

export default function App() {
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem('w101-tab') as Tab) || 'calc');
  const go = (t: Tab) => { setTab(t); localStorage.setItem('w101-tab', t); };
  // On a phone the tabs are one row you swipe: keep the open one in view.
  useEffect(() => {
    const nav = document.querySelector('.tabs');
    const on = nav?.querySelector<HTMLElement>('button.on');
    if (nav && on && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
  }, [tab]);
  return (
    <SyncProvider>
    <div className="app">
      <header className="app-header">
        <h1><Icon name="blade" size={26} /> Wizard101 Damage Calculator</h1>
        <span className="header-tools">
          <SyncBadge onOpen={() => go('settings')} />
          <CharacterSwitch />
        </span>
        <nav className="tabs">
          <button className={tab === 'calc' ? 'on' : ''} onClick={() => go('calc')}>Damage calculator</button>
          <button className={tab === 'stats' ? 'on' : ''} onClick={() => go('stats')}>Player stats</button>
          <button className={tab === 'settings' ? 'on' : ''} onClick={() => go('settings')}>Settings & backup</button>
          <button className={tab === 'deck' ? 'on' : ''} onClick={() => go('deck')}>Deck builder</button>
          <button className={tab === 'pets' ? 'on' : ''} onClick={() => go('pets')}>Pets</button>
          <button className={tab === 'gear' ? 'on' : ''} onClick={() => go('gear')}>Gear</button>
          <button className={tab === 'tc' ? 'on' : ''} onClick={() => go('tc')}>Treasure Cards</button>
          <button className={tab === 'garden' ? 'on' : ''} onClick={() => go('garden')}>Gardening</button>
        </nav>
      </header>
      <main>
        {tab === 'calc' && <CalculatorPage onDecks={() => go('deck')} />}
        {tab === 'stats' && <PlayerStatsPanel />}
        {tab === 'settings' && <SettingsPanel />}
        {tab === 'deck' && <DeckPage onUse={() => go('calc')} />}
        {tab === 'pets' && <Suspense fallback={<p className="hint">Loading pets…</p>}><PetsPage /></Suspense>}
        {tab === 'gear' && <Suspense fallback={<p className="hint">Loading gear…</p>}><GearPage /></Suspense>}
        {tab === 'tc' && <Suspense fallback={<p className="hint">Loading Treasure Cards…</p>}><TreasureCardsPage /></Suspense>}
        {tab === 'garden' && <Suspense fallback={<p className="hint">Loading Gardening…</p>}><GardenPage /></Suspense>}
      </main>
      <footer className="app-footer">
        Unofficial fan-made tool, not affiliated with KingsIsle Entertainment. Wizard101 and its icons are trademarks of KingsIsle. Spell values are editable defaults, so check them against the game.
      </footer>
    </div>
    </SyncProvider>
  );
}
