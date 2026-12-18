import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { blockUser, unblockUser } from '../../helpers/blockHelpers';
import { acceptFriend, notifyFriendsChanged, removeFriend, requestFriend } from '../../helpers/friendHelpers';
import { notifyLoginRequired } from '../../helpers/loginRequired';
import { fetchPlayer } from '../../helpers/profileHelpers';
import { selectUser } from '../../store/auth.reducer';
import { ruleButtonClass } from '../Auth/AuthPageLayout';
import GameLogo from '../Brand/GameLogo';
import TrophyCase from './TrophyCase';

const PERIODS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
  { id: 'all', label: 'All time' },
];

const tabClass = (active) =>
  `border-b-2 py-space-sm font-sans text-kicker uppercase tracking-kicker ${
    active ? 'border-secondary text-primary' : 'border-transparent text-muted hover:text-primary'
  }`;

const formatStat = (game) => {
  if (game.rank_basis === 'guesses') {
    if (game.best_guesses == null) return '—';
    return game.guess_cap ? `${game.best_guesses}/${game.guess_cap}` : String(game.best_guesses);
  }
  return game.best_score == null ? '—' : String(game.best_score);
};

const PublicProfile = ({ handle }) => {
  const user = useSelector(selectUser);
  const [player, setPlayer] = useState(null);
  const [span, setSpan] = useState('today');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const load = (period = span) => {
    fetchPlayer(handle, period)
      .then((data) => {
        setPlayer(data);
        setError('');
      })
      .catch((err) => setError(err.message || 'Could not load this profile.'));
  };

  useEffect(() => {
    load(span);
  }, [handle, span]);

  const follow = async () => {
    if (!player || pending) return;
    if (!user?.user_id) {
      notifyLoginRequired('friend_request');
      return;
    }
    setPending(true);
    try {
      if (player.relation?.status === 'incoming') await acceptFriend(player.relation.friendship_id);
      else if (player.relation?.status === 'outgoing' || player.relation?.status === 'friends') {
        await removeFriend(player.relation.friendship_id);
      } else await requestFriend(player.user.handle);
      notifyFriendsChanged();
      load(span);
    } catch (err) {
      setError(err.message || 'Could not add friend.');
    } finally {
      setPending(false);
    }
  };

  const toggleBlock = async () => {
    if (!player || pending) return;
    if (!user?.user_id) {
      notifyLoginRequired('block');
      return;
    }
    setPending(true);
    try {
      if (player.blocked) await unblockUser(player.user.user_id);
      else await blockUser(player.user.user_id);
      load(span);
    } catch (err) {
      setError(err.message || 'Could not update this block.');
    } finally {
      setPending(false);
    }
  };

  if (error && !player) {
    return <p role="alert" className="font-sans text-body-md text-error">{error}</p>;
  }
  if (!player) return null;
  const name = player.user.display_name || player.user.handle;
  const status = player.relation?.status;
  const label = status === 'friends' ? 'Unfriend' : status === 'outgoing' ? 'Cancel request' : status === 'incoming' ? 'Accept' : 'Add Friend';
  const yours = Array.isArray(player.viewer_stats) ? player.viewer_stats : null;
  const mine = new Map((yours || []).map((game) => [game.slug, game]));
  const rows = (player.stats || []).map((game) => ({
    slug: game.slug,
    name: game.name,
    theirs: game,
    mine: mine.get(game.slug) || null,
  }));
  if (yours) {
    for (const game of yours) {
      if (!rows.some((row) => row.slug === game.slug)) {
        rows.push({ slug: game.slug, name: game.name, theirs: null, mine: game });
      }
    }
  }

  return (
    <section>
      <div className="flex items-center gap-space-md">
        {player.user.portrait_url ? (
          <img src={player.user.portrait_url} alt="" className="portrait h-16 w-16 border border-primary object-cover" />
        ) : (
          <span className="portrait flex h-16 w-16 items-center justify-center border border-primary font-masthead text-headline-md text-primary">
            {name.trim().charAt(0).toUpperCase()}
          </span>
        )}
        <div>
          <h1 className="font-masthead text-headline-lg text-primary">{name}</h1>
          <p className="font-mono text-caption text-muted">@{player.user.handle}</p>
        </div>
      </div>
      {status !== 'self' ? (
        <div className="mt-space-lg flex flex-wrap gap-space-sm">
          <button
            type="button"
            disabled={pending}
            onClick={follow}
            className={ruleButtonClass}
          >
            {label}
          </button>
          <button
            type="button"
            disabled={pending}
            data-track={player.blocked ? 'Unblock' : 'Block'}
            onClick={toggleBlock}
            className={ruleButtonClass}
          >
            {player.blocked ? 'Unblock' : 'Block'}
          </button>
        </div>
      ) : null}
      <TrophyCase trophies={player.trophies || []} />
      {error ? <p role="alert" className="mt-space-sm font-sans text-body-md text-error">{error}</p> : null}
      <nav aria-label="Stats period" className="mt-space-lg flex gap-space-lg">
        {PERIODS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={span === item.id}
            onClick={() => setSpan(item.id)}
            className={tabClass(span === item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {rows.length ? (
        <div className="mt-space-md">
          <div className={`grid gap-space-md border-b border-border py-space-sm ${yours ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <span className="font-sans text-kicker uppercase tracking-kicker text-muted">Game</span>
            <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">Best Score</span>
            {yours ? <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">You</span> : null}
          </div>
          <ul>
            {rows.map((row) => (
              <li key={row.slug} className={`grid items-center gap-space-md border-b border-border py-space-sm ${yours ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <span className="flex items-center gap-space-sm font-sans text-body-md text-primary">
                  <GameLogo slug={row.slug} />
                  {row.name}
                </span>
                <span className="text-right font-mono text-body-md text-primary">{row.theirs ? formatStat(row.theirs) : '—'}</span>
                {yours ? (
                  <span className="text-right font-mono text-body-md text-primary">{row.mine ? formatStat(row.mine) : '—'}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <h2 className="mt-space-lg font-masthead text-headline-md text-primary">Nothing filed.</h2>
      )}
    </section>
  );
};

export default PublicProfile;
