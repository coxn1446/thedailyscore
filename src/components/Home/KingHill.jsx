import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import GameLogo from '../Brand/GameLogo';
import { fetchHill, streakLabel } from '../../helpers/hillHelpers';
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

const applyGames = (kings, games) => {
  if (!Array.isArray(kings)) return [];
  if (!Array.isArray(games) || !games.length) {
    return [...kings].sort((a, b) => Number(b.days) - Number(a.days));
  }
  const order = new Map(games.map((game, index) => [game.slug, index]));
  return kings
    .filter((row) => order.has(row.game?.slug) && Number(row.days) >= 2)
    .sort((a, b) => {
      const days = Number(b.days) - Number(a.days);
      if (days) return days;
      return (order.get(a.game.slug) ?? order.size) - (order.get(b.game.slug) ?? order.size);
    });
};

const KingHill = ({ scope = 'global', games = null, embedded = false }) => {
  const user = useSelector(selectUser);
  const activeScope = scope === 'friends' ? 'friends' : 'global';
  const [payload, setPayload] = useState(() => {
    const cached = visitRead(user?.user_id, 'hill');
    if (!cached) return null;
    const cachedScope = cached.scope === 'friends' ? 'friends' : 'global';
    return cachedScope === activeScope ? cached : null;
  });
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const cached = visitRead(user?.user_id, 'hill');
    const cachedScope = cached?.scope === 'friends' ? 'friends' : 'global';
    if (cached && cachedScope === activeScope) setPayload(cached);
    else if (cached) setPayload(null);

    const load = () => {
      fetchHill({ scope: activeScope })
        .then((data) => {
          visitWrite(user?.user_id, 'hill', '', data);
          if (!cancelled) {
            setPayload(data);
            setError('');
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setPayload((current) => current || { kings: [] });
            setError(err.message || 'Could not load the kings');
          }
        });
    };
    load();
    window.addEventListener(SCORE_POSTED, load);
    window.addEventListener(FRIENDS_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(SCORE_POSTED, load);
      window.removeEventListener(FRIENDS_EVENT, load);
    };
  }, [activeScope, user?.user_id]);

  const kings = applyGames(payload?.kings, games).filter((row) => Number(row.days) >= 2);

  const body = (
    <>
      {embedded ? null : (
        <p className="font-sans text-kicker uppercase tracking-kicker text-secondary">King of the Hill</p>
      )}
      {error ? (
        <p role="alert" className="mt-space-sm font-sans text-body-md text-error">{error}</p>
      ) : null}
      {!payload && !error ? <Loading /> : null}
      {payload && !kings.length && !error ? (
        <p className="mt-space-sm font-masthead text-headline-md text-primary">No kings today.</p>
      ) : null}
      {kings.length ? (
        <ol className="mt-space-md">
          {kings.map((row) => {
            const boardHref = `/board?game=${encodeURIComponent(row.game.slug)}&period=today${
              activeScope === 'friends' ? '&scope=friends' : ''
            }`;
            const profileHref = row.user?.handle
              ? (Number(row.user.user_id) === Number(user?.user_id) ? '/profile' : `/profile/${row.user.handle}`)
              : '/profile';
            return (
              <li
                key={row.game.slug}
                data-testid={`king-hill-${row.game.slug}`}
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
    return <div data-testid="king-hill">{body}</div>;
  }

  return (
    <section aria-label="King of the Hill" data-testid="king-hill" className="mt-space-md w-full border border-border-strong bg-background px-space-sm py-space-sm">
      {body}
    </section>
  );
};

export default KingHill;
