import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { inkButtonClass, ruleButtonClass } from '../components/Auth/AuthPageLayout';
import { UnreadMark } from '../components/Brand/Marks';
import { Portrait } from '../components/Home/ScoreFeed';
import { acceptFriend, declineFriend, notifyFriendsChanged } from '../helpers/friendHelpers';
import {
  fetchNotifications,
  markNotificationsRead,
  notifyNotificationsChanged,
} from '../helpers/notificationHelpers';
import { relativeTime } from '../utils/relativeTime';
import { MastheadSlot } from '../components/Layout/MastheadSlot';
import { visitRead, visitWrite } from '../utils/visitCache';
import { useSelector } from 'react-redux';
import { selectUser } from '../store/auth.reducer';
import Loading from '../components/Loading/Loading';

const nameOf = (actor) => actor?.display_name || actor?.handle || 'Someone';

const scorePhrase = (game) => {
  if (!game?.name) return 'score';
  if (game.puzzle_number == null) return game.name;
  return `${game.name} #${game.puzzle_number}`;
};

const ActorLink = ({ actor, children }) => {
  if (!actor?.handle) return children || nameOf(actor);
  return (
    <Link
      to={`/profile/${actor.handle}`}
      onClick={(event) => event.stopPropagation()}
      className="underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
    >
      {children || nameOf(actor)}
    </Link>
  );
};

const likeCopy = (item) => {
  const actors = Array.isArray(item.actors) && item.actors.length ? item.actors : (item.actor ? [item.actor] : []);
  const others = Number(item.others_count) || 0;
  const phrase = scorePhrase(item.game);
  if (!actors.length) return `Someone liked your ${phrase}.`;
  if (actors.length === 1 && !others) {
    return <>
      <ActorLink actor={actors[0]} />
      {` liked your ${phrase}.`}
    </>;
  }
  if (actors.length === 1 && others) {
    return <>
      <ActorLink actor={actors[0]} />
      {` and ${others} ${others === 1 ? 'other' : 'others'} liked your ${phrase}.`}
    </>;
  }
  if (actors.length >= 2 && !others) {
    return <>
      <ActorLink actor={actors[0]} />
      {' and '}
      <ActorLink actor={actors[1]} />
      {` liked your ${phrase}.`}
    </>;
  }
  return <>
    <ActorLink actor={actors[0]} />
    {' and '}
    <ActorLink actor={actors[1]} />
    {` and ${others} ${others === 1 ? 'other' : 'others'} liked your ${phrase}.`}
  </>;
};

const Notifications = () => {
  const navigate = useNavigate();
  const user = useSelector(selectUser);
  const cached = visitRead(user?.user_id, 'notifications');
  const [items, setItems] = useState(() => cached?.notifications || null);
  const [freshIds, setFreshIds] = useState(() => new Set());
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState(null);

  const load = () => {
    fetchNotifications()
      .then(async (data) => {
        const list = data.notifications || [];
        visitWrite(user?.user_id, 'notifications', '', { notifications: list });
        const unread = new Set(list.filter((item) => !item.read).map((item) => item.notification_id));
        setFreshIds(unread);
        setItems(list);
        setError('');
        if (unread.size) {
          await markNotificationsRead().catch(() => {});
          notifyNotificationsChanged();
        }
      })
      .catch((err) => setError(err.message || 'Could not load notifications.'));
  };

  useEffect(() => {
    load();
  }, []);

  const respond = async (item, accept) => {
    if (pendingId) return;
    const previous = items;
    setPendingId(item.notification_id);
    setItems((current) => (current || []).map((row) => (
      row.notification_id === item.notification_id
        ? { ...row, friendship_status: accept ? 'accepted' : 'declined' }
        : row
    )));
    try {
      if (accept) await acceptFriend(item.friendship_id);
      else await declineFriend(item.friendship_id);
      notifyFriendsChanged();
      visitWrite(user?.user_id, 'notifications', '', {
        notifications: (previous || []).map((row) => (
          row.notification_id === item.notification_id
            ? { ...row, friendship_status: accept ? 'accepted' : 'declined' }
            : row
        )),
      });
    } catch (err) {
      setItems(previous);
      toast.error(err.message || 'Could not update the request');
    } finally {
      setPendingId(null);
    }
  };

  const openItem = (item) => {
    if (item.kind === 'game_request' || item.kind === 'feature_request' || item.kind === 'bug_report' || item.kind === 'comment_flag' || item.kind === 'developer_support') {
      navigate('/admin');
      return;
    }
    if (item.score_id) {
      navigate(`/post/${item.score_id}`);
      return;
    }
    if (item.kind === 'top_story') {
      navigate('/');
      return;
    }
    if ((item.kind === 'friend_request' || item.kind === 'friend_accept') && item.actor?.handle) {
      navigate(`/profile/${item.actor.handle}`);
    }
  };

  const portraits = (item) => {
    const actors = Array.isArray(item.actors) && item.actors.length
      ? item.actors
      : (item.actor ? [item.actor] : []);
    return actors.slice(0, 3);
  };

  return (
    <section data-testid="desk-notifications" className="mx-auto w-full max-w-measure pt-space-md">
      <div className="flex items-center justify-between gap-space-sm border-b-2 border-primary pb-space-sm">
        <h1 className="min-w-0 font-masthead text-headline-lg-mobile text-primary text-balance md:text-headline-lg">Notifications</h1>
        <MastheadSlot />
      </div>
      {error ? <p role="alert" className="mt-space-md font-sans text-body-md text-error">{error}</p> : null}
      {!items && !error ? <Loading /> : null}
      {items && !items.length ? (
        <h2 className="mt-space-lg font-masthead text-headline-md text-primary">No notifications.</h2>
      ) : null}
      {items?.length ? (
        <ul className="mt-space-md border border-border divide-y divide-border">
          {items.map((item) => {
            const when = relativeTime(item.created_at);
            const pending = item.kind === 'friend_request' && item.friendship_status === 'pending' && item.friendship_id;
            const staff = item.kind === 'game_request' || item.kind === 'feature_request' || item.kind === 'bug_report' || item.kind === 'comment_flag' || item.kind === 'developer_support';
            const target = item.kind === 'top_story'
              || item.score_id
              || staff
              || ((item.kind === 'friend_request' || item.kind === 'friend_accept') && item.actor?.handle);
            const faces = portraits(item);
            const unread = freshIds.has(item.notification_id);
            return (
              <li key={item.notification_id}>
                <div
                  role={target ? 'link' : undefined}
                  tabIndex={target ? 0 : undefined}
                  onClick={() => openItem(item)}
                  onKeyDown={(event) => {
                    if (!target) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openItem(item);
                    }
                  }}
                  className={`flex flex-col p-space-sm lg:p-space-md ${unread ? 'border-l-4 border-secondary bg-inset' : 'bg-background'} ${target ? 'cursor-pointer hover:bg-surface' : ''}`}
                >
                  <div className="flex gap-space-sm lg:items-start">
                    <div className="flex shrink-0 -space-x-2">
                      {faces.length ? faces.map((actor) => (
                        <span key={actor.user_id} className="relative">
                          <Portrait user={actor} />
                        </span>
                      )) : <Portrait user={null} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`flex items-start gap-space-xs font-sans text-body-md ${unread ? 'text-secondary' : 'text-primary'}`}>
                        {unread ? <UnreadMark className="mt-space-xs h-3 w-3 shrink-0" /> : null}
                        <span className="min-w-0">
                        {item.kind === 'like' ? likeCopy(item) : null}
                        {item.kind === 'comment_like' ? <>
                          <ActorLink actor={item.actor} />
                          {` liked your comment on ${scorePhrase(item.game)}.`}
                        </> : null}
                        {item.kind === 'comment' ? <>
                          <ActorLink actor={item.actor} />
                          {` commented on your ${scorePhrase(item.game)}.`}
                        </> : null}
                        {item.kind === 'mention' ? <>
                          <ActorLink actor={item.actor} />
                          {` mentioned you on ${scorePhrase(item.game)}.`}
                        </> : null}
                        {item.kind === 'friend_accept' ? <>
                          <ActorLink actor={item.actor} />
                          {' accepted your friend request.'}
                        </> : null}
                        {item.kind === 'friend_request' && item.friendship_status === 'accepted' ? <>
                          <ActorLink actor={item.actor} />
                          {' is a friend.'}
                        </> : null}
                        {item.kind === 'friend_request' && item.friendship_status !== 'accepted' ? <>
                          <ActorLink actor={item.actor} />
                          {' sent a friend request.'}
                        </> : null}
                        {item.kind === 'game_request' ? <>
                          <ActorLink actor={item.actor} />
                          {' requested a game.'}
                        </> : null}
                        {item.kind === 'feature_request' ? <>
                          <ActorLink actor={item.actor} />
                          {' requested a feature.'}
                        </> : null}
                        {item.kind === 'bug_report' ? <>
                          <ActorLink actor={item.actor} />
                          {' reported a bug.'}
                        </> : null}
                        {item.kind === 'comment_flag' ? <>
                          <ActorLink actor={item.actor} />
                          {' flagged a comment.'}
                        </> : null}
                        {item.kind === 'game_request_reply' ? <>
                          <ActorLink actor={item.actor} />
                          {' replied to your game request.'}
                          {item.body ? <span className="mt-space-xs block whitespace-pre-wrap break-words">{item.body}</span> : null}
                        </> : null}
                        {item.kind === 'feature_request_reply' ? <>
                          <ActorLink actor={item.actor} />
                          {' replied to your feature request.'}
                          {item.body ? <span className="mt-space-xs block whitespace-pre-wrap break-words">{item.body}</span> : null}
                        </> : null}
                        {item.kind === 'bug_report_reply' ? <>
                          <ActorLink actor={item.actor} />
                          {' replied to your bug report.'}
                          {item.body ? <span className="mt-space-xs block whitespace-pre-wrap break-words">{item.body}</span> : null}
                        </> : null}
                        {item.kind === 'developer_support' ? <>
                          <ActorLink actor={item.actor} />
                          {' asked for developer help.'}
                        </> : null}
                        {item.kind === 'developer_support_reply' ? <>
                          <ActorLink actor={item.actor} />
                          {' replied to your developer support request.'}
                          {item.body ? <span className="mt-space-xs block whitespace-pre-wrap break-words">{item.body}</span> : null}
                        </> : null}
                        {item.kind === 'top_story' ? (item.body || 'A new Top Story is up.') : null}
                        </span>
                      </p>
                      {pending ? (
                        <div className="mt-space-sm flex gap-space-sm" onClick={(event) => event.stopPropagation()}>
                          <button type="button" onClick={() => respond(item, true)} className={inkButtonClass}>
                            Accept
                          </button>
                          <button type="button" onClick={() => respond(item, false)} className={ruleButtonClass}>
                            Decline
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {(item.score_id && item.game?.name) || when ? (
                    <p className="mt-space-xs font-mono text-caption text-muted">
                      {item.score_id && item.game?.name ? <span>{scorePhrase(item.game)}</span> : null}
                      {when ? <span>{item.score_id && item.game?.name ? ' · ' : ''}{when}</span> : null}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
};

export default Notifications;
