import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import GameLogo from '../Brand/GameLogo';
import Loading from '../Loading/Loading';
import { fetchBoardGlance } from '../../helpers/boardHelpers';
import { mergeGuestIntoGlance } from '../../helpers/guestBoard';
import { guestEnabledSlugs, guestGameOrder } from '../../helpers/guestCache';
import { notifyLoginRequired } from '../../helpers/loginRequired';
import {
  SCORE_POSTED,
  formatBestGuesses,
  formatGuesses,
  formatResult,
  formatScore,
} from '../../helpers/scoreHelpers';
import { selectUser } from '../../store/auth.reducer';
import { ordinal } from '../../utils/ordinal';

const PERIODS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Week' },
  { id: 'all', label: 'All time' },
];

const SCOPES = [
  { id: 'global', label: 'Global' },
  { id: 'friends', label: 'Friends' },
];

const DESKTOP_QUERY = '(min-width: 1024px)';

const tabClass = (active) =>
  `inline-flex items-center gap-space-sm border-b-2 py-space-sm font-sans text-kicker uppercase tracking-kicker ${
    active ? 'border-secondary text-primary' : 'border-transparent text-muted hover:text-primary'
  }`;

const periodValue = (bag, period) => {
  if (!bag) return null;
  if (period === 'week') return bag.week;
  if (period === 'all') return bag.all;
  return bag.today;
};

const formatPlayers = (value) => {
  const count = Number(value);
  if (!Number.isFinite(count) || count <= 0) return null;
  return String(count);
};

const formatRankShare = (rank, players) => {
  const mark = ordinal(rank);
  const pool = formatPlayers(players);
  if (mark === '—' && !pool) return '—';
  if (mark === '—') return `—/${pool}`;
  if (!pool) return `${mark}/—`;
  return `${mark}/${pool}`;
};

const filterGuestRows = (rows) => {
  const enabled = guestEnabledSlugs();
  const rank = new Map(guestGameOrder().map((slug, index) => [slug, index]));
  const listed = enabled ? rows.filter((row) => enabled.has(row.slug)) : rows;
  return [...listed].sort(
    (a, b) => (rank.get(a.slug) ?? rank.size) - (rank.get(b.slug) ?? rank.size)
  );
};

const nameOf = (entry) => entry?.display_name || entry?.handle || 'Reader';

const Portrait = ({ entry, className = 'h-8 w-8' }) => {
  const initial = nameOf(entry).trim().charAt(0).toUpperCase();
  if (entry?.portrait_url) {
    return (
      <img
        src={entry.portrait_url}
        alt=""
        className={`portrait shrink-0 border border-primary object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`portrait flex shrink-0 items-center justify-center border border-primary bg-background font-masthead text-body-md text-primary ${className}`}
    >
      {initial}
    </span>
  );
};

const entryMark = (entry, game) => {
  if (!entry) return '—';
  if (game?.rank_basis === 'guesses') {
    if (entry.layout === 'summary') return formatBestGuesses(entry.best, game.guess_cap);
    return formatGuesses(entry.guesses, entry.solved, game.guess_cap);
  }
  if (entry.layout === 'summary') {
    return formatScore(entry.average ?? entry.weighted ?? entry.score) || '—';
  }
  return formatResult({
    ...entry,
    slug: game?.slug,
    rank_basis: game?.rank_basis,
    guess_cap: game?.guess_cap,
    game,
  }) || '—';
};

const scopeBundle = (row, scope) => {
  if (scope === 'friends') return row.friends || null;
  return row.global || {
    ranks: row.global_rank,
    players: row.players,
    leaders: { today: [], week: [], all: [] },
    mine: { today: null, week: null, all: null },
  };
};

const GlanceCard = ({ row, period, scope }) => {
  const bundle = scopeBundle(row, scope);
  const leaders = periodValue(bundle?.leaders, period) || [];
  const mine = periodValue(bundle?.mine, period);
  const best = leaders[0] || null;
  const rest = leaders.slice(1);
  const showYou = Boolean(mine) && !leaders.some((entry) => entry.mine || entry.user_id === mine.user_id);
  const boardHref = `/board?game=${encodeURIComponent(row.slug)}&period=${period}${
    scope === 'friends' ? '&scope=friends' : ''
  }${row.slug === 'redactle' || row.slug === 'semantle' ? '&hints=none' : ''}`;

  return (
    <article className="flex h-full flex-col border border-border-strong bg-background">
      <Link
        to={boardHref}
        className="flex items-center gap-space-sm border-b border-border px-space-md py-space-sm text-primary hover:text-secondary"
      >
        <GameLogo slug={row.slug} className="h-6 w-6" />
        <span className="font-masthead text-headline-md">{row.name}</span>
      </Link>
      {best ? (
        best.score_id && best.layout !== 'summary' ? (
          <Link
            to={`/post/${best.score_id}`}
            className="flex items-center gap-space-sm border-b border-border px-space-md py-space-md text-primary"
          >
            <span className="shrink-0 font-mono text-caption uppercase tracking-kicker text-secondary">
              1st
            </span>
            <Portrait entry={best} className="h-10 w-10" />
            <span className="min-w-0 flex-1 truncate font-sans text-body-md underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary">
              {best.mine ? 'You' : nameOf(best)}
            </span>
            <pre className="shrink-0 text-right font-mono text-body-md underline decoration-primary underline-offset-2 whitespace-pre-wrap hover:text-secondary hover:decoration-secondary">
              {entryMark(best, row)}
            </pre>
          </Link>
        ) : (
          <div className="flex items-center gap-space-sm border-b border-border px-space-md py-space-md">
            <span className="shrink-0 font-mono text-caption uppercase tracking-kicker text-secondary">
              1st
            </span>
            <Portrait entry={best} className="h-10 w-10" />
            <Link
              to={best.handle ? (best.mine ? '/profile' : `/profile/${best.handle}`) : '/profile'}
              className="min-w-0 flex-1 truncate font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
            >
              {best.mine ? 'You' : nameOf(best)}
            </Link>
            <pre className="shrink-0 text-right font-mono text-body-md text-primary whitespace-pre-wrap">
              {entryMark(best, row)}
            </pre>
          </div>
        )
      ) : (
        <p className="border-b border-border px-space-md py-space-md font-sans text-body-md text-muted">
          Nothing filed.
        </p>
      )}
      <ol className="flex-1 px-space-md">
        {rest.map((entry) => (
          <li
            key={`${entry.user_id}-${entry.score_id ?? entry.rank}`}
            className={`border-b border-border ${entry.mine ? 'bg-inset' : ''}`}
          >
            {entry.score_id && entry.layout !== 'summary' ? (
              <Link
                to={`/post/${entry.score_id}`}
                className="flex items-center gap-space-sm py-space-sm text-primary"
              >
                <span className="w-8 shrink-0 font-mono text-body-md">{entry.rank}.</span>
                <Portrait entry={entry} />
                <span className="min-w-0 flex-1 truncate font-sans text-body-md underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary">
                  {entry.mine ? 'You' : nameOf(entry)}
                </span>
                <span className="shrink-0 text-right font-mono text-caption text-muted underline decoration-muted underline-offset-2 hover:text-primary hover:decoration-primary">
                  {entryMark(entry, row)}
                </span>
              </Link>
            ) : (
              <div className="flex items-center gap-space-sm py-space-sm">
                <span className="w-8 shrink-0 font-mono text-body-md text-primary">{entry.rank}.</span>
                <Portrait entry={entry} />
                {entry.handle ? (
                  <Link
                    to={entry.mine ? '/profile' : `/profile/${entry.handle}`}
                    className="min-w-0 flex-1 truncate font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
                  >
                    {entry.mine ? 'You' : nameOf(entry)}
                  </Link>
                ) : (
                  <span className="min-w-0 flex-1 truncate font-sans text-body-md text-primary">
                    {entry.mine ? 'You' : nameOf(entry)}
                  </span>
                )}
                <span className="shrink-0 text-right font-mono text-caption text-muted">{entryMark(entry, row)}</span>
              </div>
            )}
          </li>
        ))}
      </ol>
      {showYou ? (
        <div className="mt-auto border-t border-primary bg-inset px-space-md py-space-sm">
          <p className="font-mono text-body-md text-primary">
            {mine.rank}. You
          </p>
        </div>
      ) : null}
    </article>
  );
};

const BoardGlance = ({ refreshKey = 0, onReady }) => {
  const user = useSelector(selectUser);
  const [period, setPeriod] = useState('today');
  const [scope, setScope] = useState('global');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [desktop, setDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(DESKTOP_QUERY).matches
  );

  const chooseScope = (next) => {
    if (next === 'friends' && !user?.user_id) {
      notifyLoginRequired();
      return;
    }
    setScope(next);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const media = window.matchMedia(DESKTOP_QUERY);
    const sync = () => setDesktop(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (scope === 'friends' && !user?.user_id) setScope('global');
  }, [scope, user?.user_id]);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      setError('');
      fetchBoardGlance()
        .then((data) => {
          if (cancelled || !data) return;
          const next = data.rows || [];
          setRows(user?.user_id ? next : mergeGuestIntoGlance(filterGuestRows(next)));
        })
        .catch((err) => {
          if (!cancelled) setError(err.message || 'Could not load the board.');
        })
        .finally(() => {
          if (!cancelled) onReady?.();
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
  }, [user?.user_id, refreshKey, onReady]);

  return (
    <section data-testid="board-glance" className="mt-space-lg border-t-2 border-primary pt-space-md">
      <div className="flex flex-wrap items-center gap-space-lg bg-inset px-space-md py-space-sm">
        <nav aria-label="Time period" className="flex flex-wrap gap-space-lg">
          {PERIODS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === period}
              onClick={() => setPeriod(item.id)}
              className={tabClass(item.id === period)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        {desktop ? (
          <>
            <span aria-hidden="true" className="font-mono text-caption text-muted">|</span>
            <nav aria-label="Board scope" className="flex flex-wrap gap-space-lg">
              {SCOPES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.id === scope}
                  onClick={() => chooseScope(item.id)}
                  className={tabClass(item.id === scope)}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-space-md font-sans text-body-md text-error">{error}</p>
      ) : null}
      {!rows && !error ? <Loading label="Setting type…" /> : null}
      {rows && rows.length === 0 && !error ? (
        <p className="mt-space-md font-sans text-body-md text-muted">No games on.</p>
      ) : null}
      {rows && rows.length && !desktop ? (
        <table data-testid="board-glance-table" className="mt-space-sm w-full border-collapse">
          <thead>
            <tr className="border-b border-border">
              <th className="py-space-sm text-left font-sans text-kicker uppercase tracking-kicker text-muted">Game</th>
              <th className="py-space-sm text-center font-sans text-kicker uppercase tracking-kicker text-muted">Top</th>
              <th className="py-space-sm text-right font-sans text-kicker uppercase tracking-kicker text-muted">Global</th>
              <th className="py-space-sm text-right font-sans text-kicker uppercase tracking-kicker text-muted">Friends</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const global = formatRankShare(
                periodValue(row.global_rank, period),
                periodValue(row.players, period)
              );
              const friends = row.friends_rank
                ? formatRankShare(
                  periodValue(row.friends_rank, period),
                  periodValue(row.friends?.players, period)
                )
                : '—';
              const top = (periodValue(row.global?.leaders, period) || [])[0] || null;
              return (
                <tr key={row.slug} className="border-b border-border">
                  <td className="py-space-sm">
                    <Link
                      to={`/board?game=${encodeURIComponent(row.slug)}&period=${period}${
                        row.slug === 'redactle' || row.slug === 'semantle' ? '&hints=none' : ''
                      }`}
                      className="inline-flex items-center gap-space-sm text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
                    >
                      <GameLogo slug={row.slug} className="h-6 w-6" />
                      <span className="font-sans text-body-md">{row.name}</span>
                    </Link>
                  </td>
                  <td className="py-space-sm text-center">
                    {top ? (
                      <Link
                        to={
                          top.score_id && top.layout !== 'summary'
                            ? `/post/${top.score_id}`
                            : (top.handle ? `/profile/${top.handle}` : '/profile')
                        }
                        aria-label={nameOf(top)}
                        className="inline-flex"
                      >
                        <Portrait entry={top} />
                      </Link>
                    ) : (
                      <span className="font-mono text-body-md text-muted">—</span>
                    )}
                  </td>
                  <td className="py-space-sm text-right font-mono text-body-md text-primary">{global}</td>
                  <td className="py-space-sm text-right font-mono text-body-md text-primary">{friends}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      {rows && rows.length && desktop ? (
        <div data-testid="board-glance-cards" className="mt-space-md grid grid-cols-3 gap-space-md">
          {rows.map((row) => (
            <GlanceCard key={row.slug} row={row} period={period} scope={scope} />
          ))}
        </div>
      ) : null}
    </section>
  );
};

export default BoardGlance;
