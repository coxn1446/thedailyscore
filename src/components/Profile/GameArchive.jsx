import React, { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { inkButtonClass, ruleButtonClass } from '../Auth/AuthPageLayout';
import GameLogo from '../Brand/GameLogo';
import { GAME_LINKS } from '../../helpers/gameCatalog';
import { deleteGuestScore, guestArchiveRows, guestHomeGames } from '../../helpers/guestCache';
import { fetchMyGames } from '../../helpers/profileHelpers';
import { SCORE_POSTED, deleteScore, fetchArchive, formatMetrics, formatResult } from '../../helpers/scoreHelpers';
import { selectUser } from '../../store/auth.reducer';
import { visitRead, visitWrite } from '../../utils/visitCache';

const tabClass = (active) =>
  `border-b-2 py-space-sm font-sans text-kicker uppercase tracking-kicker ${
    active ? 'border-secondary text-primary' : 'border-transparent text-muted hover:text-primary'
  }`;

const ARCHIVE_PAGE = 20;

const SONGLESS_LABELS = {
  'top-hits': 'Top Hits',
  pop: 'Pop',
  rock: 'Rock',
  'hip-hop': 'Hip Hop',
  edm: 'EDM',
};

const catalogGames = () => GAME_LINKS.map((game) => ({ slug: game.slug, name: game.name }));

const activeFrom = (data) => {
  const listed = Array.isArray(data?.games) ? data.games : null;
  if (!listed) return catalogGames();
  return listed
    .filter((game) => game.enabled !== false && game.slug)
    .map((game) => ({ slug: game.slug, name: game.name || game.slug }));
};

const formatLogged = (value, timeZone) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone || 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};

const resultKey = (row) => {
  if (row.game?.rank_basis === 'guesses') {
    if (row.solved === false) return Number.POSITIVE_INFINITY;
    const guesses = Number(row.guesses);
    return Number.isNaN(guesses) ? Number.POSITIVE_INFINITY : guesses;
  }
  const score = Number(row.score);
  if (Number.isNaN(score)) return Number.POSITIVE_INFINITY;
  return row.game?.sort_direction === 'lower' ? score : -score;
};

const DeleteScoreDialog = ({ pending, onCancel, onConfirm }) => {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-inset px-margin" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-score-title"
        className="w-full max-w-md border border-primary bg-background p-space-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="font-sans text-kicker uppercase tracking-kicker text-secondary">The Daily Score</p>
        <h2 id="delete-score-title" className="mt-space-sm font-masthead text-headline-md text-primary">
          Delete score
        </h2>
        <p className="mt-space-md font-sans text-body-md text-primary">
          This removes the score and its post.
        </p>
        <div className="mt-space-lg flex gap-space-sm">
          <button type="button" onClick={onConfirm} disabled={pending} className={inkButtonClass}>
            Delete score
          </button>
          <button type="button" onClick={onCancel} disabled={pending} className={ruleButtonClass}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

const GameArchive = ({ timeZone }) => {
  const user = useSelector(selectUser);
  const [game, setGame] = useState('');
  const [sort, setSort] = useState('newest');
  const cachedArchive = visitRead(user?.user_id, 'archive', `${game}|${sort}`);
  const [scores, setScores] = useState(() => cachedArchive?.scores || []);
  const [active, setActive] = useState(() => cachedArchive?.games || []);
  const [pendingId, setPendingId] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const [loaded, setLoaded] = useState(() => Boolean(cachedArchive));
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(() => Boolean(cachedArchive?.hasMore));
  const [guestPages, setGuestPages] = useState(1);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      const gamesPromise = user?.user_id
        ? fetchMyGames().then(activeFrom).catch(() => catalogGames())
        : Promise.resolve(guestHomeGames());
      const scoresPromise = user?.user_id
        ? fetchArchive({ game: game || undefined, sort, offset: 0, limit: ARCHIVE_PAGE })
          .then((data) => ({ scores: data.scores || [], hasMore: Boolean(data.has_more) }))
          .catch(() => ({ scores: [], hasMore: false }))
        : Promise.resolve(null);
      Promise.all([scoresPromise, gamesPromise]).then(([filed, games]) => {
        if (user?.user_id && filed) {
          visitWrite(user.user_id, 'archive', `${game}|${sort}`, {
            scores: filed.scores,
            hasMore: filed.hasMore,
            games,
          });
        }
        if (cancelled) return;
        setActive(games);
        if (filed) {
          setScores(filed.scores);
          setHasMore(filed.hasMore);
        } else {
          setScores(guestArchiveRows());
          setGuestPages(1);
        }
        setLoaded(true);
      });
    };
    load();
    window.addEventListener(SCORE_POSTED, load);
    return () => {
      cancelled = true;
      window.removeEventListener(SCORE_POSTED, load);
    };
  }, [user?.user_id, game, sort]);

  const activeSlugs = useMemo(() => new Set(active.map((item) => item.slug)), [active]);

  const visible = useMemo(() => {
    if (user?.user_id) return scores;
    const filed = scores.filter((row) => activeSlugs.has(row.game?.slug));
    const filtered = game ? filed.filter((row) => row.game?.slug === game) : [...filed];
    filtered.sort((a, b) => {
      if (sort === 'best') return resultKey(a) - resultKey(b);
      if (sort === 'worst') return resultKey(b) - resultKey(a);
      const aTime = new Date(a.logged_at).getTime() || 0;
      const bTime = new Date(b.logged_at).getTime() || 0;
      return sort === 'oldest' ? aTime - bTime : bTime - aTime;
    });
    return filtered.slice(0, guestPages * ARCHIVE_PAGE);
  }, [scores, activeSlugs, game, sort, user?.user_id, guestPages]);

  const more = visible.length < scores.filter((row) => (
    !user?.user_id && activeSlugs.has(row.game?.slug) && (!game || row.game?.slug === game)
  )).length;

  const showMore = user?.user_id ? hasMore : more;

  const loadMore = async () => {
    if (!showMore || loadingMore) return;
    if (!user?.user_id) {
      setGuestPages((count) => count + 1);
      return;
    }
    setLoadingMore(true);
    try {
      const data = await fetchArchive({
        game: game || undefined,
        sort,
        offset: scores.length,
        limit: ARCHIVE_PAGE,
      });
      const next = data.scores || [];
      setScores((current) => [...current, ...next]);
      setHasMore(Boolean(data.has_more));
    } catch (err) {
      toast.error(err.message || 'Could not load scores');
    } finally {
      setLoadingMore(false);
    }
  };

  const remove = async (scoreId) => {
    setPendingId(scoreId);
    try {
      if (!user?.user_id) {
        deleteGuestScore(scoreId);
        setScores((current) => current.filter((row) => row.score_id !== scoreId));
        window.dispatchEvent(new Event(SCORE_POSTED));
        setConfirmId(null);
        return;
      }
      await deleteScore(scoreId);
      setScores((current) => current.filter((row) => row.score_id !== scoreId));
      window.dispatchEvent(new Event(SCORE_POSTED));
      setConfirmId(null);
    } catch (err) {
      toast.error(err.message || 'Could not delete the score');
    } finally {
      setPendingId(null);
    }
  };

  if (!loaded) return null;

  if (!visible.length && !game) {
    return <p className="mt-space-lg font-sans text-body-md text-primary">Nothing filed.</p>;
  }

  return (
    <div>
      <nav aria-label="Archive game" className="mt-space-sm w-full min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-contain">
        <div className="flex w-max gap-space-sm">
          {active.map((item) => {
            const selected = game === item.slug;
            return (
              <button
                key={item.slug}
                type="button"
                aria-label={item.name}
                aria-pressed={selected}
                onClick={() => setGame(selected ? '' : item.slug)}
                className={`shrink-0 border p-space-xs ${
                  selected ? 'border-primary bg-inset' : 'border-transparent hover:border-border hover:bg-surface'
                }`}
              >
                <GameLogo slug={item.slug} className="h-8 w-8" />
              </button>
            );
          })}
        </div>
      </nav>
      <nav aria-label="Archive sort" className="mt-space-sm flex gap-space-md">
        {[
          { id: 'newest', label: 'Newest' },
          { id: 'oldest', label: 'Oldest' },
          { id: 'best', label: 'Best' },
          { id: 'worst', label: 'Worst' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={sort === item.id}
            onClick={() => setSort(item.id)}
            className={tabClass(sort === item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {visible.length ? (
        <ul className="mt-space-lg space-y-space-md">
          {visible.map((row) => (
            <li key={row.score_id} className="border border-border bg-inset p-space-sm">
              <div className="flex items-baseline justify-between gap-space-md">
                <p className="flex min-w-0 items-center gap-space-sm font-sans text-body-md text-primary">
                  <GameLogo slug={row.game.slug} />
                  {row.game.name}
                </p>
                <p className="shrink-0 font-mono text-caption text-muted">{formatLogged(row.logged_at, timeZone)}</p>
              </div>
              <p className="mt-space-xs font-mono text-caption text-muted">#{row.puzzle_number}</p>
              {Array.isArray(row.genres) && row.genres.length > 1 ? (
                <ul className="mt-space-sm space-y-space-xs">
                  {row.genres.map((genre) => (
                    <li key={genre.category} className="font-mono text-body-md text-primary">
                      {SONGLESS_LABELS[genre.category] || genre.category}
                      {' '}
                      {formatResult({ ...row, score: genre.score })}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-space-sm font-mono text-headline-md text-primary">{formatResult(row)}</p>
              )}
              {formatMetrics(row.duration_seconds, row.hints) ? (
                <p className="font-mono text-caption text-muted">{formatMetrics(row.duration_seconds, row.hints)}</p>
              ) : null}
              <div className="mt-space-md">
                <button
                  type="button"
                  className={ruleButtonClass}
                  disabled={pendingId === row.score_id}
                  onClick={() => setConfirmId(row.score_id)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-space-lg font-sans text-body-md text-primary">Nothing filed.</p>
      )}
      {showMore ? (
        <button type="button" onClick={loadMore} disabled={loadingMore} className={`mt-space-lg ${ruleButtonClass}`}>
          {loadingMore ? 'Loading' : 'Load more'}
        </button>
      ) : null}
      {confirmId != null ? (
        <DeleteScoreDialog
          pending={pendingId === confirmId}
          onCancel={() => {
            if (pendingId == null) setConfirmId(null);
          }}
          onConfirm={() => remove(confirmId)}
        />
      ) : null}
    </div>
  );
};

export default GameArchive;
