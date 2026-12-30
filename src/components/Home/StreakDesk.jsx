import React, { useState } from 'react';
import KingHill from './KingHill';
import LongestStreaks from './LongestStreaks';

const TABS = [
  { id: 'hill', label: 'King of the Hill' },
  { id: 'streaks', label: 'Longest Streaks' },
];

const tabClass = (active) =>
  `inline-flex items-center gap-space-sm border-b-2 py-space-sm font-sans text-kicker uppercase tracking-kicker ${
    active ? 'border-secondary text-primary' : 'border-transparent text-muted hover:text-primary'
  }`;

const StreakDesk = ({ scope = 'global', games = null }) => {
  const [tab, setTab] = useState('hill');

  return (
    <section aria-label="Streaks" data-testid="streak-desk" className="mt-space-md w-full border border-border-strong bg-background px-space-sm py-space-sm">
      <nav aria-label="Streak lists" className="flex flex-wrap gap-space-lg">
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
