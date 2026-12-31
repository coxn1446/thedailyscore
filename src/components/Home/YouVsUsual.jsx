import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  fetchUsual,
  guestUsual,
  presentUsualRow,
  usualCaption,
  usualDeck,
  usualMark,
} from '../../helpers/usualHelpers';
import { SCORE_POSTED } from '../../helpers/scoreHelpers';
import { selectUser } from '../../store/auth.reducer';
import { visitRead, visitWrite } from '../../utils/visitCache';

const applyGames = (games, enabled) => {
  const rows = (Array.isArray(games) ? games : []).map(presentUsualRow);
  if (!Array.isArray(enabled) || !enabled.length) return rows;
  const order = new Map(enabled.map((game, index) => [game.slug, index]));
  return rows
    .filter((row) => order.has(row.slug))
    .sort((a, b) => (order.get(a.slug) ?? order.size) - (order.get(b.slug) ?? order.size));
};

const GAME_FILL = {
  'map-tap': 'fill-game-map-tap',
  krillion: 'fill-game-krillion',
  'size-it-up': 'fill-game-size-it-up',
  wordle: 'fill-game-wordle',
  redactle: 'fill-game-redactle',
  'time-guesser': 'fill-game-time-guesser',
  semantle: 'fill-game-semantle',
  farflung: 'fill-game-farflung',
  eraly: 'fill-game-eraly',
  fermi: 'fill-game-fermi',
  noillirk: 'fill-game-noillirk',
  'world-warp': 'fill-game-world-warp',
  travle: 'fill-game-travle',
  medrare: 'fill-game-medrare',
  blird: 'fill-game-blird',
  'krillion-nyc': 'fill-game-krillion-nyc',
  songless: 'fill-game-songless',
  'closest-to-the-pin': 'fill-game-closest-to-the-pin',
  scorillion: 'fill-game-scorillion',
  'deep-sleeper': 'fill-game-deep-sleeper',
  glyph: 'fill-game-glyph',
  globle: 'fill-game-globle',
  flagle: 'fill-game-flagle',
  'paint-swirl': 'fill-game-paint-swirl',
  cinenerdle: 'fill-game-cinenerdle',
};

const UsualBar = ({ row }) => {
  if (row.outcome === 'first') return null;
  const fill = Math.max(0, Math.min(1, Number(row.bar) || 0)) * 50;
  return (
    <svg viewBox="0 0 100 8" preserveAspectRatio="none" className="mt-space-sm h-2 w-full" aria-hidden="true">
      <rect x="0" y="0" width="100" height="8" className="fill-module" />
      {row.outcome === 'better' ? (
        <rect x="50" y="0" width={fill} height="8" className={GAME_FILL[row.slug] || 'fill-game-wordle'} />
      ) : null}
      {row.outcome === 'worse' ? (
        <rect x={50 - fill} y="0" width={fill} height="8" className="fill-secondary" />
      ) : null}
      <rect x="49.5" y="0" width="1" height="8" className="fill-primary" />
    </svg>
  );
};

const YouVsUsual = ({ games = null }) => {
  const user = useSelector(selectUser);
  const [payload, setPayload] = useState(() => visitRead(user?.user_id, 'usual') || null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const cached = visitRead(user?.user_id, 'usual');
    if (cached) setPayload(cached);

    const load = () => {
      const request = user?.user_id ? fetchUsual() : Promise.resolve(guestUsual());
      request
        .then((data) => {
          visitWrite(user?.user_id, 'usual', '', data);
          if (!cancelled) {
            setPayload(data);
            setError('');
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setPayload((current) => current || { games: [] });
            setError(err.message || 'Could not load your usual');
          }
        });
    };
    load();
    window.addEventListener(SCORE_POSTED, load);
    window.addEventListener('ds:games', load);
    return () => {
      cancelled = true;
      window.removeEventListener(SCORE_POSTED, load);
      window.removeEventListener('ds:games', load);
    };
  }, [user?.user_id]);

  const rows = applyGames(payload?.games, games);
  if (!rows.length && !error) return null;

  const deck = usualDeck(rows);

  return (
    <section aria-label="You vs. your usual" data-testid="you-vs-usual" className="mt-space-lg w-full border border-border-strong bg-background px-space-md py-space-md">
      <h2 className="border-b-2 border-primary pb-space-xs font-masthead text-headline-md text-primary">You vs. your usual</h2>
      {deck ? (
        <p className="mt-space-xs font-sans text-body-md text-muted">{deck}</p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-space-sm font-sans text-body-md text-error">{error}</p>
      ) : null}
      {rows.length ? (
        <ol className="mt-space-md">
          {rows.map((row) => (
            <li
              key={row.slug}
              data-testid={`you-vs-usual-${row.slug}`}
              className="border-b border-border py-space-sm last:border-b-0"
            >
              <div className="flex items-baseline justify-between gap-space-sm">
                <p className="font-sans text-body-md text-primary">{row.name}</p>
                <p className="font-mono text-headline-md text-primary">{usualMark(row)}</p>
              </div>
              <UsualBar row={row} />
              <p className="mt-space-xs font-sans text-body-md text-muted">{usualCaption(row)}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
};

export default YouVsUsual;
