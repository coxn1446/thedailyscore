import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { CalendarMark } from '../components/Brand/Marks';
import GameLogo from '../components/Brand/GameLogo';
import BoardOverview from '../components/Board/BoardOverview';
import BoardRegister from '../components/Board/BoardRegister';
import Loading from '../components/Loading/Loading';
import { fetchBoard } from '../helpers/boardHelpers';
import { FRIENDS_EVENT } from '../helpers/friendHelpers';
import { mergeGuestIntoBoard } from '../helpers/guestBoard';
import { gamesByGenre } from '../helpers/gameCatalog';
import { guestGameOn, guestGameOrder, guestHasCustomGames } from '../helpers/guestCache';
import { notifyLoginRequired } from '../helpers/loginRequired';
import { SCORE_POSTED } from '../helpers/scoreHelpers';
import { selectUser } from '../store/auth.reducer';
import { SONGLESS_VIEWS } from '../helpers/songlessScore';
import { MastheadSlot } from '../components/Layout/MastheadSlot';
import { visitRead, visitWrite } from '../utils/visitCache';

const PERIODS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Week' },
  { id: 'all', label: 'All time' },
  { id: 'custom', label: 'Custom' },
];

const OVERVIEW_PERIODS = new Set(['today', 'week', 'all']);

const SCOPES = [
  { id: 'global', label: 'Global' },
  { id: 'friends', label: 'Friends' },
];

const HINT_GAMES = new Set(['redactle', 'semantle']);

const HINTS = [
  { id: 'none', label: 'No hints' },
  { id: 'used', label: 'With hints' },
];

const songlessCategory = (value) => (
  SONGLESS_VIEWS.some((item) => item.id === value) ? value : 'all'
);

const ALL_TIME_LISTS = ['all_time_scores', 'all_time_leaderboard', 'all_time_entries'];

const keepLoadedAllTime = (fresh, current) => {
  const loaded = Number(current?.all_time_offset || 0);
  if (!fresh?.board || !current?.board || loaded <= 0) return fresh;
  const board = { ...fresh.board };
  ALL_TIME_LISTS.forEach((key) => {
    const head = Array.isArray(fresh.board[key]) ? fresh.board[key] : [];
    const prior = Array.isArray(current.board[key]) ? current.board[key] : [];
    board[key] = [...head, ...prior.slice(head.length)];
  });
  return {
    ...fresh,
    board,
    has_more: current.has_more,
    all_time_offset: loaded,
  };
};

const chipClass = (active, idle = 'bg-background text-muted hover:text-primary') =>
  `inline-flex items-center gap-space-sm px-space-sm py-space-xs font-sans text-caption font-bold uppercase tracking-kicker ${
    active ? 'bg-primary text-on-primary' : idle
  }`;

const gameChipClass = (active) =>
  `inline-flex shrink-0 items-center gap-space-sm whitespace-nowrap px-space-sm py-space-xs font-sans text-caption font-bold uppercase tracking-kicker ${
    active ? 'bg-primary text-on-primary' : 'text-muted hover:text-primary'
  }`;

const Board = () => {
  const user = useSelector(selectUser);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedGame = searchParams.get('game') || '';
  const period = PERIODS.some((item) => item.id === searchParams.get('period'))
    ? searchParams.get('period')
    : 'today';
  const scope = searchParams.get('scope') === 'friends' ? 'friends' : 'global';
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
  const view = searchParams.get('view') === 'scores' || searchParams.get('view') === 'board'
    ? searchParams.get('view')
    : '';
  const hints = HINT_GAMES.has(selectedGame) && searchParams.get('hints') === 'used' ? 'used' : 'none';
  const category = selectedGame === 'songless' ? songlessCategory(searchParams.get('category')) : '';
  const boardExtra = [selectedGame, scope, period, from, to, hints, category].join('|');
  const [payload, setPayload] = useState(() => (
    selectedGame ? visitRead(user?.user_id, 'board', boardExtra) || null : null
  ));
  const [loadError, setLoadError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const gameRow = useRef(null);

  const choose = (key, value) => {
    if (key === 'scope' && value === 'friends' && !user?.user_id) {
      notifyLoginRequired('friends_board');
      return;
    }
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === 'period' && value !== 'custom') {
      next.delete('from');
      next.delete('to');
    }
    if (key === 'game') {
      if (HINT_GAMES.has(value)) {
        if (!next.get('hints')) next.set('hints', 'none');
      } else {
        next.delete('hints');
      }
      if (value === 'songless') {
        if (!next.get('category')) next.set('category', 'all');
      } else {
        next.delete('category');
      }
    }
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    if (!selectedGame) {
      setPayload(null);
      setLoadError('');
      return undefined;
    }
    if (scope === 'friends' && !user?.user_id) {
      notifyLoginRequired('friends_board');
      const next = new URLSearchParams(searchParams);
      next.delete('scope');
      setSearchParams(next, { replace: true });
      return undefined;
    }
    let cancelled = false;
    const cached = visitRead(user?.user_id, 'board', boardExtra);
    if (cached) setPayload(cached);
    else setPayload(null);
    const load = () => {
      setLoadError('');
      fetchBoard({
        game: selectedGame,
        scope: scope === 'friends' ? 'friends' : 'global',
        from: period === 'custom' ? from : '',
        to: period === 'custom' ? (to || from) : '',
        hints: HINT_GAMES.has(selectedGame) ? hints : undefined,
        category: selectedGame === 'songless' ? category : undefined,
      })
        .then((data) => {
          if (!data) return;
          let next = data;
          if (!user?.user_id) {
            const rank = new Map(guestGameOrder().map((slug, index) => [slug, index]));
            const byOrder = (list) => [...list].sort(
              (a, b) => (rank.get(a.slug) ?? rank.size) - (rank.get(b.slug) ?? rank.size)
            );
            const games = (guestHasCustomGames() ? byOrder(data.games || []) : (data.games || []))
              .filter((game) => guestGameOn(game.slug) || game.slug === selectedGame);
            const standings = (guestHasCustomGames() ? byOrder(data.standings || []) : (data.standings || []))
              .filter((row) => guestGameOn(row.slug) || row.slug === selectedGame);
            next = mergeGuestIntoBoard({
              ...data,
              games,
              standings,
            }, undefined, selectedGame === 'songless' ? category : 'all');
          }
          setPayload((current) => {
            const merged = keepLoadedAllTime(next, current);
            visitWrite(user?.user_id, 'board', boardExtra, merged);
            return cancelled ? current : merged;
          });
        })
        .catch((err) => {
          if (!cancelled) setLoadError(err.message || 'Could not load the board.');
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
  }, [selectedGame, scope, period, from, to, hints, category, user?.user_id, boardExtra]);

  useEffect(() => {
    if (!HINT_GAMES.has(selectedGame)) return undefined;
    if (searchParams.get('hints') === 'used' || searchParams.get('hints') === 'none') return undefined;
    const next = new URLSearchParams(searchParams);
    next.set('hints', 'none');
    setSearchParams(next, { replace: true });
    return undefined;
  }, [selectedGame, searchParams, setSearchParams]);

  useEffect(() => {
    if (selectedGame !== 'songless') return undefined;
    if (SONGLESS_VIEWS.some((item) => item.id === searchParams.get('category'))) return undefined;
    const next = new URLSearchParams(searchParams);
    next.set('category', 'all');
    setSearchParams(next, { replace: true });
    return undefined;
  }, [selectedGame, searchParams, setSearchParams]);

  const games = payload?.games || [];
  const overviewPeriod = OVERVIEW_PERIODS.has(period) ? period : 'today';

  useEffect(() => {
    if (!selectedGame || !payload) return;
    if (games.some((game) => game.slug === selectedGame)) return;
    const next = new URLSearchParams(searchParams);
    next.delete('game');
    next.delete('hints');
    next.delete('category');
    next.delete('view');
    setSearchParams(next, { replace: true });
  }, [games, payload, searchParams, selectedGame, setSearchParams]);

  useEffect(() => {
    const row = gameRow.current;
    if (!row || !selectedGame) return;
    const current = row.querySelector('[aria-pressed="true"]');
    if (!current) return;
    const start = current.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft;
    const end = start + current.offsetWidth;
    if (start < row.scrollLeft) row.scrollLeft = start;
    else if (end > row.scrollLeft + row.clientWidth) row.scrollLeft = end - row.clientWidth;
  }, [selectedGame, games.length]);

  const standing = (payload?.standings || []).find((row) => row.slug === selectedGame) || null;
  const board = payload?.board?.slug === selectedGame ? payload.board : null;

  if (!selectedGame) {
    return (
      <div data-testid="desk-board" className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden pt-space-md">
        <BoardOverview
          period={overviewPeriod}
          onPeriod={(next) => choose('period', next)}
        />
      </div>
    );
  }

  return (
    <div data-testid="desk-board" className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden pt-space-md">
      <div className="flex shrink-0 flex-col gap-space-md">
        {games.length ? (
          <nav ref={gameRow} aria-label="Games" className="w-full min-w-0 touch-pan-x overflow-x-auto overflow-y-hidden overscroll-x-contain bg-module">
            <div className="flex w-max items-end gap-space-lg px-space-md py-space-sm">
              {gamesByGenre(games, payload?.popularity).map((genre) => (
                <div key={genre.id} className="flex shrink-0 flex-col gap-space-xs">
                  <span className="font-sans text-kicker uppercase tracking-kicker text-secondary">{genre.name}</span>
                  <div className="flex gap-space-xs">
                    {genre.games.map((game) => (
                      <button
                        key={game.slug}
                        type="button"
                        aria-pressed={game.slug === selectedGame}
                        data-track="Board game"
                        data-track-game={game.slug}
                        onClick={() => choose('game', game.slug)}
                        className={gameChipClass(game.slug === selectedGame)}
                      >
                        <GameLogo slug={game.slug} />
                        {game.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </nav>
        ) : null}
        <div className="flex flex-col gap-space-md bg-inset px-space-md py-space-sm">
          <div className="flex flex-wrap items-center justify-between gap-space-sm lg:flex-nowrap">
            <nav aria-label="Time period" className="inline-flex min-w-0 max-w-full flex-nowrap overflow-x-auto border border-border-strong">
              {PERIODS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.id === period}
                  data-track={`Board · ${item.label}`}
                  onClick={() => choose('period', item.id)}
                  className={`${chipClass(item.id === period, 'bg-inset text-muted hover:text-primary')} shrink-0`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
            <div className="ml-auto lg:ml-0">
              <MastheadSlot />
            </div>
          </div>
          {period === 'custom' ? (
            <div className="flex flex-wrap gap-space-sm">
              <label className="font-sans text-kicker uppercase tracking-kicker text-muted">
                <span className="flex items-center gap-space-xs">
                  <CalendarMark className="h-4 w-4" />
                  From
                </span>
                <input
                  type="date"
                  value={from}
                  onChange={(event) => choose('from', event.target.value)}
                  className="mt-space-xs block border border-border-strong bg-background px-space-sm py-space-sm text-base text-primary"
                />
              </label>
              <label className="font-sans text-kicker uppercase tracking-kicker text-muted">
                <span className="flex items-center gap-space-xs">
                  <CalendarMark className="h-4 w-4" />
                  To
                </span>
                <input
                  type="date"
                  value={to}
                  onChange={(event) => choose('to', event.target.value)}
                  className="mt-space-xs block border border-border-strong bg-background px-space-sm py-space-sm text-base text-primary"
                />
              </label>
            </div>
          ) : null}
        </div>
        <nav aria-label="Board scope" className="inline-flex w-fit border border-border-strong">
          {SCOPES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={scope === item.id}
              data-track={`Scope · ${item.label}`}
              onClick={() => choose('scope', item.id === 'global' ? '' : item.id)}
              className={chipClass(scope === item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        {HINT_GAMES.has(selectedGame) ? (
          <nav aria-label="Hints" className="inline-flex w-fit max-w-full flex-wrap border border-border-strong">
            {HINTS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={hints === item.id}
                data-track={`Hints · ${item.label}`}
                onClick={() => choose('hints', item.id)}
                className={chipClass(hints === item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        ) : null}
        {selectedGame === 'songless' ? (
          <nav aria-label="Songless category" className="inline-flex w-fit max-w-full flex-wrap border border-border-strong">
            {SONGLESS_VIEWS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={category === item.id}
                data-track={`Songless · ${item.label}`}
                onClick={() => choose('category', item.id)}
                className={chipClass(category === item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        ) : null}
      </div>
      <div className="min-h-0 min-w-0 flex-1 touch-pan-y overflow-x-hidden overflow-y-auto overscroll-x-none">
      {loadError ? (
        <p role="alert" className="mt-space-lg font-sans text-body-md text-error">{loadError}</p>
      ) : null}
      {!payload && !loadError ? <Loading /> : null}
      {payload && selectedGame ? (
        <BoardRegister
          board={board}
          standing={standing}
          period={period}
          view={view}
          scope={scope}
          onView={(next) => choose('view', next)}
          hasMore={Boolean(payload?.has_more)}
          loadingMore={loadingMore}
          onLoadMore={() => {
            if (loadingMore || !payload?.has_more) return;
            const nextOffset = Number(payload.all_time_offset || 0) + 100;
            setLoadingMore(true);
            fetchBoard({
              game: selectedGame,
              scope: scope === 'friends' ? 'friends' : 'global',
              from: period === 'custom' ? from : '',
              to: period === 'custom' ? (to || from) : '',
              hints: HINT_GAMES.has(selectedGame) ? hints : undefined,
              category: selectedGame === 'songless' ? category : undefined,
              offset: nextOffset,
            })
              .then((data) => {
                if (!data?.board) return;
                setPayload((current) => {
                  if (!current?.board) return current;
                  const merged = {
                    ...current,
                    has_more: Boolean(data.has_more),
                    all_time_offset: data.all_time_offset ?? nextOffset,
                    board: {
                      ...current.board,
                      all_time_scores: [
                        ...(current.board.all_time_scores || []),
                        ...(data.board.all_time_scores || []),
                      ],
                      all_time_leaderboard: [
                        ...(current.board.all_time_leaderboard || []),
                        ...(data.board.all_time_leaderboard || []),
                      ],
                      all_time_entries: [
                        ...(current.board.all_time_entries || []),
                        ...(data.board.all_time_entries || []),
                      ],
                    },
                  };
                  visitWrite(user?.user_id, 'board', boardExtra, merged);
                  return merged;
                });
              })
              .catch((err) => {
                setLoadError(err.message || 'Could not load the board.');
              })
              .finally(() => setLoadingMore(false));
          }}
        />
      ) : null}
      </div>
    </div>
  );
};

export default Board;
