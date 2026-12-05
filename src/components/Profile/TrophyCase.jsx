import React, { useEffect, useState } from 'react';
import { CloseMark } from '../Brand/Marks';
import TrophyTip from '../Brand/TrophyTip';
import { TrophySeal, TROPHY_SEAL_TITLES } from '../Brand/TrophySeals';

const VISIBLE = 12;
const SEAL_SIZE = 'h-12 w-12';

const formatDay = (value) => {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

const winLabel = (count) => {
  const n = Math.max(1, Number(count) || 1);
  return n === 1 ? '1 win' : `${n} wins`;
};

const rowKey = (row) => `${row.trophy_id}:${row.game_id || 0}`;

const TrophyCase = ({ trophies = [], empty = false }) => {
  const [open, setOpen] = useState(false);
  const list = Array.isArray(trophies) ? trophies : [];

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!list.length) {
    if (!empty) return null;
    return <p className="mt-space-md font-sans text-body-md text-muted">File scores to earn trophies.</p>;
  }

  const shown = list.slice(0, VISIBLE);

  return (
    <div className="mt-space-md w-full">
      <p className="font-sans text-kicker uppercase tracking-kicker text-muted">Trophy Case</p>
      <div className="mt-space-sm flex flex-wrap items-end justify-center gap-space-md">
        {shown.map((row) => (
          <div key={rowKey(row)} className="flex max-w-20 flex-col items-center gap-space-xs">
            <TrophyTip
              trophyId={row.trophy_id}
              title={row.title || TROPHY_SEAL_TITLES[row.trophy_id]}
              description={row.description}
              gameSlug={row.game_slug}
              className={SEAL_SIZE}
            />
            <span className="text-center font-mono text-caption text-muted">{winLabel(row.award_count)}</span>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-space-sm font-sans text-kicker uppercase tracking-kicker text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
      >
        {`All (${list.length})`}
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-inset px-margin"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="trophies-title"
            className="flex h-[70dvh] w-full max-w-md flex-col border border-primary bg-background p-space-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-start justify-between gap-space-md">
              <h2 id="trophies-title" className="font-masthead text-headline-md text-primary">
                Trophies
              </h2>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="text-primary">
                <CloseMark />
              </button>
            </div>
            <div className="mt-space-md min-h-0 flex-1 overflow-y-auto">
              <ul>
                {list.map((row) => (
                  <li
                    key={rowKey(row)}
                    className="flex items-center gap-space-md border-b border-border py-space-sm"
                  >
                    <TrophySeal
                      trophyId={row.trophy_id}
                      className={SEAL_SIZE}
                      gameSlug={row.game_slug}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-sans text-body-md text-primary">
                        {row.title || TROPHY_SEAL_TITLES[row.trophy_id] || row.trophy_id}
                      </p>
                      <p className="font-mono text-caption text-muted">{winLabel(row.award_count)}</p>
                      {row.awarded_at ? (
                        <p className="font-mono text-caption text-muted">{formatDay(row.awarded_at)}</p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default TrophyCase;
