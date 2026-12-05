import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  TROPHY_SEAL_IDS,
  TROPHY_SEAL_TITLES,
  TrophySeal,
} from '../components/Brand/TrophySeals';
import { applyNightMode } from '../utils/nightMode';

const SAMPLE_SLUG = 'wordle';

const Row = ({ sizeClass, label }) => (
  <div className="border border-border p-space-md">
    <p className="font-sans text-kicker uppercase tracking-kicker text-muted">{label}</p>
    <div className="mt-space-md flex flex-wrap items-center justify-center gap-space-sm">
      {TROPHY_SEAL_IDS.map((id) => (
        <div key={id} className="flex flex-col items-center gap-space-xs">
          <TrophySeal
            trophyId={id}
            className={sizeClass}
            gameSlug={id.startsWith('new_high') || id.startsWith('podium') ? SAMPLE_SLUG : null}
          />
          <span className="max-w-16 text-center font-mono text-caption text-muted">{TROPHY_SEAL_TITLES[id]}</span>
        </div>
      ))}
    </div>
  </div>
);

const TrophySealsDev = () => {
  const [night, setNight] = useState(() => document.documentElement.classList.contains('night'));

  useEffect(() => {
    applyNightMode(night);
  }, [night]);

  return (
    <main className="mx-auto max-w-2xl px-space-lg py-space-xl text-primary">
      <Link to="/" className="font-sans text-kicker uppercase tracking-kicker text-primary underline underline-offset-2">
        ← Back
      </Link>
      <h1 className="mt-space-lg font-masthead text-headline-lg text-primary">Trophy Seals</h1>
      <p className="mt-space-sm font-sans text-body-md text-muted">Usage strip for acceptance gates.</p>
      <button
        type="button"
        onClick={() => setNight((value) => !value)}
        className="mt-space-md border border-primary px-space-md py-space-sm font-sans text-kicker uppercase tracking-kicker text-primary"
      >
        {night ? 'Day' : 'Night'}
      </button>
      <div className="mt-space-lg flex flex-col gap-space-lg">
        <Row sizeClass="h-8 w-8" label="Feed · bottom right" />
        <Row sizeClass="h-12 w-12" label="Profile · trophy case" />
      </div>
    </main>
  );
};

export default TrophySealsDev;
