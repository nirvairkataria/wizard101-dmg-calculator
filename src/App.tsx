import { useState } from 'react';
import { CalculatorPage } from './components/CalculatorPage';
import { PlayerStatsPanel } from './components/PlayerStatsPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { Icon } from './components/Icon';

type Tab = 'calc' | 'stats' | 'settings' | 'deck';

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
        </nav>
      </header>
      <main>
        {tab === 'calc' && <CalculatorPage />}
        {tab === 'stats' && <PlayerStatsPanel />}
        {tab === 'settings' && <SettingsPanel />}
        {tab === 'deck' && <div className="page"><section className="card"><h2>Deck builder</h2><p className="empty">Coming soon.</p></section></div>}
      </main>
      <footer className="app-footer">
        Unofficial fan-made tool, not affiliated with KingsIsle Entertainment. Wizard101 and its icons are trademarks of KingsIsle. Spell values are editable defaults, so check them against the game.
      </footer>
    </div>
  );
}
