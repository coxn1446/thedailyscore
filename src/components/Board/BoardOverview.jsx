import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import GameLogo from '../Brand/GameLogo';
import Loading from '../Loading/Loading';
import { fetchBoardGlance } from '../../helpers/boardHelpers';
import { FRIENDS_EVENT } from '../../helpers/friendHelpers';
import { portraitInitial } from '../../helpers/portrait';
import { mergeGuestIntoGlance } from '../../helpers/guestBoard';
import { gamesByGenre } from '../../helpers/gameCatalog';
import { guestGameOn, guestGameOrder, guestHasCustomGames } from '../../helpers/guestCache';
import { SCORE_POSTED } from '../../helpers/scoreHelpers';
import { selectUser } from '../../store/auth.reducer';
import { ordinal } from '../../utils/ordinal';
import { MastheadSlot } from '../Layout/MastheadSlot';
import { visitRead, visitWrite } from '../../utils/visitCache';

const PERIODS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Week' },
  { id: 'all', label: 'All time' },
];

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

const orderGuestRows = (rows) => {
  const rank = new Map(guestGameOrder().map((slug, index) => [slug, index]));
  return [...rows].sort(
    (a, b) => (rank.get(a.slug) ?? rank.size) - (rank.get(b.slug) ?? rank.size)
  );
};

const nameOf = (entry) => entry?.display_name || entry?.handle || 'Reader';

const Portrait = ({ entry, className = 'h-8 w-8' }) => {
  const initial = portraitInitial(nameOf(entry));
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

const overviewFromGlance = (data, userId) => {
  const next = (data.rows || []).filter((row) => row.enabled !== false && guestGameOn(row.slug));
  if (userId) return next;
  return mergeGuestIntoGlance(guestHasCustomGames() ? orderGuestRows(next) : next);
};

const BoardOverview = ({ period, onPeriod }) => {
  const user = useSelector(selectUser);
  const cached = visitRead(user?.user_id, 'glance');
  const [rows, setRows] = useState(() => (cached ? overviewFromGlance(cached, user?.user_id) : null));
  const [popularity, setPopularity] = useState(() => cached?.popularity || cached?.rows || []);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      setError('');
      fetchBoardGlance()
        .then((data) => {
          if (!data) return;
          visitWrite(user?.user_id, 'glance', '', data);
          if (cancelled) return;
          setPopularity(data.popularity || data.rows || []);
          setRows(overviewFromGlance(data, user?.user_id));
        })
        .catch((err) => {
          if (!cancelled) setError(err.message || 'Could not load the board.');
        });
    };
    load();
    window.addEventListener(SCORE_POSTED, load);
    window.addEventListener('ds:games', load);
    window.addEventListener(FRIENDS_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(SCORE_POSTED, load);
      window.removeEventListener('ds:games', load);
      window.removeEventListener(FRIENDS_EVENT, load);
    };
  }, [user?.user_id]);

  return (
    <section data-testid="board-overview" className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-space-sm bg-inset px-space-md py-space-sm">
        <nav aria-label="Time period" className="flex min-w-0 flex-1 flex-wrap gap-space-lg">
          {PERIODS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === period}
              data-track={`Board · ${item.label}`}
              onClick={() => onPeriod(item.id)}
              className={tabClass(item.id === period)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <MastheadSlot />
      </div>
      <div className="min-h-0 min-w-0 flex-1 touch-pan-y overflow-x-hidden overflow-y-auto overscroll-x-none">
        {error ? (
          <p role="alert" className="mt-space-md px-space-md font-sans text-body-md text-error">{error}</p>
        ) : null}
        {!rows && !error ? <Loading label="Setting type…" /> : null}
        {rows && rows.length === 0 && !error ? (
          <p className="mt-space-md px-space-md font-sans text-body-md text-muted">No games on.</p>
        ) : null}
        {rows && rows.length ? (
          <table data-testid="board-overview-table" className="mt-space-sm w-full border-collapse px-space-md">
            <thead>
              <tr className="border-b border-border">
                <th className="px-space-md py-space-sm text-left font-sans text-kicker uppercase tracking-kicker text-muted">Game</th>
                <th className="px-space-md py-space-sm text-center font-sans text-kicker uppercase tracking-kicker text-muted">Leader</th>
                <th className="px-space-md py-space-sm text-right font-sans text-kicker uppercase tracking-kicker text-muted">Global</th>
                <th className="px-space-md py-space-sm text-right font-sans text-kicker uppercase tracking-kicker text-muted">Friends</th>
              </tr>
            </thead>
            <tbody>
              {gamesByGenre(rows, popularity).map((genre) => (
                <React.Fragment key={genre.id}>
                  <tr className="border-b border-border bg-inset">
                    <th colSpan={4} className="px-space-md py-space-sm text-left font-sans text-kicker uppercase tracking-kicker text-muted">
                      {genre.name}
                    </th>
                  </tr>
                  {genre.games.map((row) => {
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
                        <td className="px-space-md py-space-sm">
                          <Link
                            to={`/board?game=${encodeURIComponent(row.slug)}&period=${period}${
                              row.slug === 'redactle' || row.slug === 'semantle' ? '&hints=none' : ''
                            }${row.slug === 'songless' ? '&category=all' : ''}`}
                            data-track="Open board"
                            data-track-game={row.slug}
                            className="inline-flex items-center gap-space-sm text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
                          >
                            <GameLogo slug={row.slug} className="h-6 w-6" />
                            <span className="font-sans text-body-md">{row.name}</span>
                          </Link>
                        </td>
                        <td className="px-space-md py-space-sm text-center">
                          {top ? (
                            <Link
                              to={
                                top.score_id && top.layout !== 'summary'
                                  ? `/post/${top.score_id}`
                                  : (top.handle ? `/profile/${top.handle}` : '/profile')
                              }
                              aria-label={nameOf(top)}
                              data-track="Leader"
                              data-track-game={row.slug}
                              className="inline-flex"
                            >
                              <Portrait entry={top} />
                            </Link>
                          ) : (
                            <span className="font-mono text-body-md text-muted">—</span>
                          )}
                        </td>
                        <td className="px-space-md py-space-sm text-right font-mono text-body-md text-primary">{global}</td>
                        <td className="px-space-md py-space-sm text-right font-mono text-body-md text-primary">{friends}</td>
                      </tr>
                    );
                  })}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
    </section>
  );
};

export default BoardOverview;
