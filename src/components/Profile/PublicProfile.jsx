import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { blockUser, unblockUser } from '../../helpers/blockHelpers';
import {
  acceptFriend,
  hideBlockedFromVisit,
  notifyFriendsChanged,
  removeFriend,
  requestFriend,
  restoreSocialVisit,
} from '../../helpers/friendHelpers';
import { notifyLoginRequired } from '../../helpers/loginRequired';
import { fetchPlayer } from '../../helpers/profileHelpers';
import { portraitInitial } from '../../helpers/portrait';
import { selectUser } from '../../store/auth.reducer';
import { inkButtonClass, ruleButtonClass } from '../Auth/AuthPageLayout';
import GameLogo from '../Brand/GameLogo';
import TrophyCase from './TrophyCase';
import { visitRead, visitWrite } from '../../utils/visitCache';
import Loading from '../Loading/Loading';

const PERIODS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
  { id: 'all', label: 'All time' },
];

const periodChipClass = (active) =>
  `px-space-sm py-space-xs font-sans text-caption font-bold uppercase tracking-kicker ${
    active ? 'bg-primary text-on-primary' : 'bg-background text-muted hover:text-primary'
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
  const [player, setPlayer] = useState(() => visitRead(user?.user_id, 'player', `${handle}:today`) || null);
  const [span, setSpan] = useState('today');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const load = (period = span) => {
    fetchPlayer(handle, period)
      .then((data) => {
        visitWrite(user?.user_id, 'player', `${handle}:${period}`, data);
        setPlayer(data);
        setError('');
      })
      .catch((err) => setError(err.message || 'Could not load this profile.'));
  };

  useEffect(() => {
    const cached = visitRead(user?.user_id, 'player', `${handle}:${span}`);
    if (cached) setPlayer(cached);
    load(span);
  }, [handle, span]);

  const rememberPlayer = (next) => {
    setPlayer(next);
    visitWrite(user?.user_id, 'player', `${handle}:${span}`, next);
  };

  const follow = async () => {
    if (!player || pending) return;
    if (!user?.user_id) {
      notifyLoginRequired('friend_request');
      return;
    }
    const previous = player;
    const status = player.relation?.status;
    const optimistic = status === 'incoming'
      ? { ...player, relation: { ...player.relation, status: 'friends' } }
      : status === 'outgoing' || status === 'friends'
        ? { ...player, relation: { ...player.relation, status: 'none', friendship_id: null } }
        : { ...player, relation: { ...player.relation, status: 'outgoing' } };
    rememberPlayer(optimistic);
    setPending(true);
    try {
      let saved;
      if (status === 'incoming') saved = await acceptFriend(player.relation.friendship_id);
      else if (status === 'outgoing' || status === 'friends') {
        await removeFriend(player.relation.friendship_id);
      } else saved = await requestFriend(player.user.handle);
      notifyFriendsChanged();
      if (saved?.friendship_id) {
        rememberPlayer({
          ...optimistic,
          relation: {
            status: saved.status === 'accepted' ? 'friends' : 'outgoing',
            friendship_id: saved.friendship_id,
          },
        });
      }
    } catch (err) {
      rememberPlayer(previous);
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
    const previous = player;
    const hiding = !previous.blocked;
    const social = hiding ? hideBlockedFromVisit(user.user_id, player.user.user_id) : null;
    rememberPlayer({ ...player, blocked: !player.blocked });
    setPending(true);
    try {
      if (previous.blocked) await unblockUser(player.user.user_id);
      else await blockUser(player.user.user_id);
      notifyFriendsChanged();
    } catch (err) {
      rememberPlayer(previous);
      restoreSocialVisit(user.user_id, social);
      setError(err.message || 'Could not update this block.');
    } finally {
      setPending(false);
    }
  };

  if (error && !player) {
    return <p role="alert" className="font-sans text-body-md text-error">{error}</p>;
  }
  if (!player) return <Loading />;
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
      <div className="flex flex-col gap-space-md border-b-2 border-primary pb-space-lg">
        <div className="flex items-center gap-space-md">
          {player.user.portrait_url ? (
            <img src={player.user.portrait_url} alt="" className="portrait h-20 w-20 border border-primary object-cover" />
          ) : (
            <span className="portrait flex h-20 w-20 items-center justify-center border border-primary font-masthead text-headline-md text-primary">
              {portraitInitial(name)}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="font-masthead text-headline-lg text-primary text-balance">{name}</h1>
            <p className="font-mono text-caption text-muted">@{player.user.handle}</p>
          </div>
        </div>
        {status !== 'self' ? (
          <div className="grid grid-cols-2 gap-space-sm">
            <button
              type="button"
              onClick={follow}
              className={`${inkButtonClass} w-full justify-center`}
            >
              {label}
            </button>
            <button
              type="button"
              data-track={player.blocked ? 'Unblock' : 'Block'}
              onClick={toggleBlock}
              className={`${ruleButtonClass} w-full justify-center`}
            >
              {player.blocked ? 'Unblock' : 'Block'}
            </button>
          </div>
        ) : null}
      </div>
      <TrophyCase trophies={player.trophies || []} />
      {error ? <p role="alert" className="mt-space-sm font-sans text-body-md text-error">{error}</p> : null}
      <div className="mt-space-lg flex flex-wrap items-center justify-between gap-space-sm">
        <h2 className="font-masthead text-headline-md text-primary">Stats</h2>
        <nav aria-label="Stats period" className="inline-flex max-w-full flex-nowrap overflow-x-auto border border-border-strong">
          {PERIODS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={span === item.id}
              onClick={() => setSpan(item.id)}
              className={`${periodChipClass(span === item.id)} shrink-0`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
      {rows.length ? (
        <div className="mt-space-md overflow-x-auto border border-border">
          <div className={`grid gap-space-md border-b-2 border-primary px-space-sm py-space-sm ${yours ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <span className="font-sans text-kicker uppercase tracking-kicker text-muted">Game</span>
            <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">Best Score</span>
            {yours ? <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">You</span> : null}
          </div>
          <ul>
            {rows.map((row) => (
              <li key={row.slug} className={`grid items-center gap-space-md border-b border-border px-space-sm py-space-sm last:border-b-0 ${yours ? 'grid-cols-3' : 'grid-cols-2'}`}>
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
