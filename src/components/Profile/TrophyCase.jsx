import React, { useEffect, useState } from 'react';
import { CloseMark } from '../Brand/Marks';
import TrophyTip from '../Brand/TrophyTip';
import { TROPHY_SEAL_TITLES } from '../Brand/TrophySeals';

const SEAL_SIZE = 'h-12 w-12';

const DAY_ORDER = ['day_games_bronze', 'day_games_silver', 'day_games_gold'];
const PODIUM_LINE = ['podium_bronze', 'podium_silver', 'podium_gold'];
const HIGH_LINE = ['new_high_bronze', 'new_high_silver', 'new_high_gold'];
const FILED_LINE = ['filed_1', 'filed_10', 'filed_100', 'filed_250', 'filed_1000'];
const GAME_FILED_LINE = ['game_filed_1', 'game_filed_10', 'game_filed_100', 'game_filed_250', 'game_filed_1000'];

const winLabel = (count) => {
  const n = Math.max(1, Number(count) || 1);
  return n === 1 ? '1 win' : `${n} wins`;
};

const showsWinCount = (trophyId) => {
  const id = String(trophyId || '');
  return id.startsWith('day_games_')
    || id.startsWith('podium_')
    || id.startsWith('new_high_')
    || id === 'daily_sweep'
    || id === 'week_streak_7';
};

const rowKey = (row) => `${row.trophy_id}:${row.game_id || 0}`;

const countOf = (trophyId) => {
  const matched = String(trophyId || '').match(/_(\d+)$/);
  return matched ? Number(matched[1]) : 0;
};

const isFeatured = (row) => {
  const id = row?.trophy_id || '';
  return id.startsWith('day_games_')
    || id === 'podium_gold'
    || id === 'week_streak_7'
    || id.startsWith('filed_')
    || id.startsWith('game_filed_');
};

const byName = (a, b) => (a.game_name || '').localeCompare(b.game_name || '');

const isGlobalFiled = (row) => String(row?.trophy_id || '').startsWith('filed_');

const isGameFiled = (row) => String(row?.trophy_id || '').startsWith('game_filed_');

const highest = (rows) => rows.reduce((best, row) => (
  countOf(row.trophy_id) > countOf(best.trophy_id) ? row : best
));

const caseVolume = (rows) => {
  const global = rows.filter(isGlobalFiled);
  const perGame = new Map();
  rows.filter(isGameFiled).forEach((row) => {
    const key = row.game_id || row.game_slug || row.game_name || 'game';
    const list = perGame.get(key) || [];
    list.push(row);
    perGame.set(key, list);
  });
  const tops = [...perGame.values()]
    .map((list) => highest(list))
    .sort(byName);
  return [...(global.length ? [highest(global)] : []), ...tops];
};

const caseSections = (rows) => {
  const day = DAY_ORDER
    .map((id) => rows.find((row) => row.trophy_id === id))
    .filter(Boolean);
  const podium = rows.filter((row) => row.trophy_id === 'podium_gold').sort(byName);
  const streak = rows.filter((row) => row.trophy_id === 'week_streak_7');
  return {
    marks: [...day, ...streak, ...caseVolume(rows)],
    podium,
  };
};

const lineOf = (rows, order) => order
  .map((id) => rows.find((row) => row.trophy_id === id))
  .filter(Boolean);

const otherSections = (rows, volumeRows = []) => {
  const sections = [];
  const global = [
    ...rows.filter((row) => row.trophy_id === 'first_filing'),
    ...rows.filter((row) => row.trophy_id === 'daily_sweep'),
  ];
  const filedLine = lineOf(volumeRows, FILED_LINE);
  const opening = [];
  if (global.length) opening.push(global);
  if (filedLine.length) opening.push(filedLine);
  if (opening.length) sections.push({ id: 'global', title: '', lines: opening });

  const games = new Map();
  const addGame = (row) => {
    const key = row.game_slug || row.game_name || 'game';
    const bucket = games.get(key) || { title: row.game_name || key, rows: [] };
    bucket.rows.push(row);
    games.set(key, bucket);
  };
  rows.forEach((row) => {
    if (row.trophy_id === 'first_filing' || row.trophy_id === 'daily_sweep') return;
    addGame(row);
  });
  volumeRows.filter(isGameFiled).forEach(addGame);
  [...games.values()]
    .sort((a, b) => a.title.localeCompare(b.title))
    .forEach((bucket) => {
      const lines = [
        lineOf(bucket.rows, PODIUM_LINE),
        lineOf(bucket.rows, HIGH_LINE),
        lineOf(bucket.rows, GAME_FILED_LINE),
      ].filter((line) => line.length);
      if (lines.length) sections.push({ id: bucket.title, title: bucket.title, lines });
    });
  return sections;
};

const Ribbon = ({ label, rows }) => {
  if (!rows.length) return null;
  return (
    <nav aria-label={label} className="mt-space-sm w-full min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-contain">
      <div className="flex w-max min-w-full items-start justify-center gap-space-md">
        {rows.map((row) => <Seal key={rowKey(row)} row={row} />)}
      </div>
    </nav>
  );
};

const SealLine = ({ rows }) => (
  <div className="mt-space-sm w-fit max-w-full overflow-x-auto overflow-y-clip overscroll-x-contain">
    <div className="flex w-max items-start gap-space-md">
      {rows.map((row) => <Seal key={rowKey(row)} row={row} />)}
    </div>
  </div>
);

const Seal = ({ row }) => (
  <div className="flex w-16 shrink-0 flex-col items-center gap-space-xs">
    <TrophyTip
      trophyId={row.trophy_id}
      title={row.title || TROPHY_SEAL_TITLES[row.trophy_id]}
      description={row.description}
      gameSlug={row.game_slug}
      className={SEAL_SIZE}
    />
    {showsWinCount(row.trophy_id) ? (
      <span className="text-center font-mono text-caption text-muted">{winLabel(row.award_count)}</span>
    ) : null}
  </div>
);

const TrophyCase = ({ trophies = [], empty = false }) => {
  const [open, setOpen] = useState(false);
  const list = Array.isArray(trophies) ? trophies : [];
  const featured = caseSections(list.filter(isFeatured));
  const volume = list.filter((row) => isGlobalFiled(row) || isGameFiled(row));
  const rest = otherSections(list.filter((row) => !isFeatured(row)), volume);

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

  return (
    <div className="mt-space-md w-full">
      <div className="flex items-baseline justify-between gap-space-md">
        <p className="font-sans text-kicker uppercase tracking-kicker text-muted">Trophy Case</p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="font-sans text-kicker uppercase tracking-kicker text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
        >
          All Trophies
        </button>
      </div>
      <Ribbon label="Marks" rows={featured.marks} />
      <Ribbon label="Podium" rows={featured.podium} />
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-inset px-margin"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="trophies-title"
            className="flex h-[70dvh] w-full max-w-md flex-col overflow-hidden border border-primary bg-background"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
              <div className="sticky top-0 z-10 flex items-start justify-between gap-space-md bg-background px-space-lg pb-space-sm pt-space-lg">
                <h2 id="trophies-title" className="font-masthead text-headline-md text-primary">
                  Trophies
                </h2>
                <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="text-primary">
                  <CloseMark />
                </button>
              </div>
              <div className="px-space-lg pb-space-lg">
                {rest.length ? rest.map((section) => (
                  <section key={section.id} className="mt-space-lg first:mt-0">
                    {section.title ? (
                      <h3 className="font-sans text-body-md text-primary">{section.title}</h3>
                    ) : null}
                    {section.lines.map((line) => (
                      <SealLine key={line.map((row) => rowKey(row)).join('|')} rows={line} />
                    ))}
                  </section>
                )) : (
                  <p className="font-sans text-body-md text-primary">Nothing else.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default TrophyCase;
