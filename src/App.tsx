import { lazy, Suspense, useState } from 'react';
import { CalculatorPage } from './components/CalculatorPage';
import { PlayerStatsPanel } from './components/PlayerStatsPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { Icon } from './components/Icon';
import { DeckPage } from './components/DeckPage';

// The pet lists are big: load them when the tab opens.
const PetsPage = lazy(() => import('./components/pets/PetsPage'));

type Tab = 'calc' | 'stats' | 'settings' | 'deck' | 'pets';

export default function App() {
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem('w101-tab') as Tab) || 'calc');
  const go = (t: Tab) => { setTab(t); localStorage.setItem('w101-tab', t); };
  return (
    <div className="app">
      <header className="app-header">
        <h1><Icon name="blade" size={26} /> Wizard101 Damage Calculator</h1>
        <nav className="tabs">
          <button className={tab === 'calc' ? 'on' : ''} onClick={() => go('calc')}>Damage calculator</button>
          <button className={tab === 'stats' ? 'on' : ''} onClick={() => go('stats')}>Player stats</button>
          <button className={tab === 'settings' ? 'on' : ''} onClick={() => go('settings')}>Rules & settings</button>
          <button className={tab === 'deck' ? 'on' : ''} onClick={() => go('deck')}>Deck builder</button>
          <button className={tab === 'pets' ? 'on' : ''} onClick={() => go('pets')}>Pets</button>
        </nav>
      </header>
      <main>
        {tab === 'calc' && <CalculatorPage onDecks={() => go('deck')} />}
        {tab === 'stats' && <PlayerStatsPanel />}
        {tab === 'settings' && <SettingsPanel />}
        {tab === 'deck' && <DeckPage onUse={() => go('calc')} />}
        {tab === 'pets' && <Suspense fallback={<p className="hint">Loading pets…</p>}><PetsPage /></Suspense>}
      </main>
      <footer className="app-footer">
        Unofficial fan-made tool, not affiliated with KingsIsle Entertainment. Wizard101 and its icons are trademarks of KingsIsle. Spell values are editable defaults, so check them against the game.
      </footer>
    </div>
  );
}
