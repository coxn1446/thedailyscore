import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import GameLogo from '../Brand/GameLogo';
import { fetchStreaks, streakLabel } from '../../helpers/streakHelpers';
import { FRIENDS_EVENT } from '../../helpers/friendHelpers';
import { portraitInitial } from '../../helpers/portrait';
import { SCORE_POSTED } from '../../helpers/scoreHelpers';
import { selectUser } from '../../store/auth.reducer';
import { visitRead, visitWrite } from '../../utils/visitCache';
import Loading from '../Loading/Loading';

const nameOf = (entry) => entry?.display_name || entry?.handle || 'Reader';

const Portrait = ({ entry }) => {
  const initial = portraitInitial(nameOf(entry));
  if (entry?.portrait_url) {
    return (
      <img
        src={entry.portrait_url}
        alt=""
        className="portrait h-8 w-8 shrink-0 border border-primary object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="portrait flex h-8 w-8 shrink-0 items-center justify-center border border-primary bg-background font-masthead text-body-md text-primary"
    >
      {initial}
    </span>
  );
};

const applyGames = (streaks, games) => {
  if (!Array.isArray(streaks)) return [];
  const rows = streaks.filter((row) => Number(row.days) >= 2);
  if (!Array.isArray(games) || !games.length) return rows.slice(0, 10);
  const allowed = new Set(games.map((game) => game.slug));
  return rows.filter((row) => allowed.has(row.game?.slug)).slice(0, 10);
};

const LongestStreaks = ({ scope = 'global', games = null, embedded = false }) => {
  const user = useSelector(selectUser);
  const activeScope = scope === 'friends' ? 'friends' : 'global';
  const [payload, setPayload] = useState(() => {
    const cached = visitRead(user?.user_id, 'streaks');
    if (!cached) return null;
    const cachedScope = cached.scope === 'friends' ? 'friends' : 'global';
    return cachedScope === activeScope ? cached : null;
  });
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const cached = visitRead(user?.user_id, 'streaks');
    const cachedScope = cached?.scope === 'friends' ? 'friends' : 'global';
    if (cached && cachedScope === activeScope) setPayload(cached);
    else if (cached) setPayload(null);

    const load = () => {
      fetchStreaks({ scope: activeScope })
        .then((data) => {
          visitWrite(user?.user_id, 'streaks', '', data);
          if (!cancelled) {
            setPayload(data);
            setError('');
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setPayload((current) => current || { streaks: [] });
            setError(err.message || 'Could not load the streaks');
          }
        });
    };
    load();
    window.addEventListener(SCORE_POSTED, load);
    window.addEventListener(FRIENDS_EVENT, load);
    window.addEventListener('ds:games', load);
    return () => {
      cancelled = true;
      window.removeEventListener(SCORE_POSTED, load);
      window.removeEventListener(FRIENDS_EVENT, load);
      window.removeEventListener('ds:games', load);
    };
  }, [activeScope, user?.user_id]);

  const streaks = applyGames(payload?.streaks, games);

  const body = (
    <>
      {embedded ? null : (
        <p className="font-sans text-kicker uppercase tracking-kicker text-secondary">Longest Streaks</p>
      )}
      {error ? (
        <p role="alert" className="mt-space-sm font-sans text-body-md text-error">{error}</p>
      ) : null}
      {!payload && !error ? <Loading /> : null}
      {payload && !streaks.length && !error ? (
        <p className="mt-space-sm font-masthead text-headline-md text-primary">No streaks today.</p>
      ) : null}
      {streaks.length ? (
        <ol className="mt-space-md">
          {streaks.map((row) => {
            const boardHref = `/board?game=${encodeURIComponent(row.game.slug)}&period=today${
              activeScope === 'friends' ? '&scope=friends' : ''
            }`;
            const profileHref = row.user?.handle
              ? (Number(row.user.user_id) === Number(user?.user_id) ? '/profile' : `/profile/${row.user.handle}`)
              : '/profile';
            return (
              <li
                key={`${row.user?.user_id}:${row.game.slug}`}
                data-testid={`longest-streaks-${row.game.slug}-${row.user?.handle || row.user?.user_id}`}
                className="flex items-center gap-space-sm border-b border-border py-space-sm last:border-b-0"
              >
                <Link
                  to={boardHref}
                  aria-label={row.game.name}
                  className="inline-flex shrink-0 text-primary hover:text-secondary"
                >
                  <GameLogo slug={row.game.slug} className="h-10 w-10 text-headline-md sm:h-6 sm:w-6 sm:text-body-md" />
                </Link>
                <span className="flex min-w-0 flex-1 flex-row items-center justify-center gap-space-sm">
                  <Portrait entry={row.user} />
                  <Link
                    to={profileHref}
                    className="min-w-0 truncate font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
                  >
                    {Number(row.user?.user_id) === Number(user?.user_id) ? 'You' : nameOf(row.user)}
                  </Link>
                </span>
                <span className="shrink-0 text-right font-mono text-body-md text-muted sm:text-caption">{streakLabel(row.days)}</span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </>
  );

  if (embedded) {
    return <div data-testid="longest-streaks">{body}</div>;
  }

  return (
    <section aria-label="Longest Streaks" data-testid="longest-streaks" className="mt-space-md w-full border border-border-strong bg-background px-space-sm py-space-sm">
      {body}
    </section>
  );
};

export default LongestStreaks;
