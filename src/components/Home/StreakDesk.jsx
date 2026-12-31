import React, { useState } from 'react';
import KingHill from './KingHill';
import LongestStreaks from './LongestStreaks';

const TABS = [
  { id: 'hill', label: 'King of the Hill' },
  { id: 'streaks', label: 'Longest Streaks' },
];

const tabClass = (active) =>
  `px-space-md py-space-xs font-sans text-caption font-bold uppercase tracking-kicker ${
    active ? 'bg-primary text-on-primary' : 'bg-background text-muted hover:text-primary'
  }`;

const StreakDesk = ({ scope = 'global', games = null }) => {
  const [tab, setTab] = useState('hill');

  return (
    <section aria-label="Streaks" data-testid="streak-desk" className="mt-space-lg w-full border border-border-strong bg-background px-space-md py-space-md">
      <nav aria-label="Streak lists" className="inline-flex border border-border-strong">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === tab}
            data-track={`Streaks · ${item.label}`}
            onClick={() => setTab(item.id)}
            className={tabClass(item.id === tab)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {tab === 'hill' ? (
        <KingHill scope={scope} games={games} embedded />
      ) : (
        <LongestStreaks scope={scope} games={games} embedded />
      )}
    </section>
  );
};

export default StreakDesk;
