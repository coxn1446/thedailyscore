import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import { inkButtonClass, ruleButtonClass } from '../Auth/AuthPageLayout';
import { fetchArchivedGroups, unarchiveGroup } from '../../helpers/groupHelpers';
import { SCORE_POSTED } from '../../helpers/scoreHelpers';
import { fetchProfile } from '../../helpers/profileHelpers';
import { portraitInitial } from '../../helpers/portrait';
import { fetchFriends } from '../../helpers/friendHelpers';
import { formatBestGuesses, formatMetrics } from '../../helpers/scoreHelpers';
import GameLogo from '../Brand/GameLogo';
import WeightTip from '../Groups/WeightTip';
import { MastheadSlot } from '../Layout/MastheadSlot';
import PublicProfile from './PublicProfile';
import ScoreChart from './ScoreChart';
import EditProfileModal from './EditProfileModal';
import FriendsModal from './FriendsModal';
import TrophyCase from './TrophyCase';
import GameArchive from './GameArchive';
import { guestStats } from '../../helpers/guestCache';
import { clientTimezone } from '../../helpers/identity';
import { selectUser, setUser } from '../../store/auth.reducer';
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

const formatBest = (game) => {
  if (game.rank_basis === 'guesses') return formatBestGuesses(game.best_guesses, game.guess_cap);
  return game.best_score == null ? '—' : String(game.best_score);
};

const formatAverage = (game) => {
  const value = game.rank_basis === 'guesses' ? game.average_guesses : game.average_score;
  if (value == null || Number.isNaN(Number(value))) return '—';
  const num = Number(value);
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
};

const ProfileDesk = () => {
  const dispatch = useDispatch();
  const { handle: routeHandle } = useParams();
  const user = useSelector(selectUser);
  const [span, setSpan] = useState('all');
  const cachedProfile = visitRead(user?.user_id, 'profile', 'all');
  const cachedFriends = visitRead(user?.user_id, 'friends');
  const [stats, setStats] = useState(() => cachedProfile?.stats || []);
  const [trophies, setTrophies] = useState(() => cachedProfile?.trophies || []);
  const [archived, setArchived] = useState([]);
  const [pendingId, setPendingId] = useState(null);
  const [archiveError, setArchiveError] = useState('');
  const [friendCount, setFriendCount] = useState(() => (cachedFriends?.friends || []).length);
  const [editOpen, setEditOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [profileReady, setProfileReady] = useState(() => Boolean(!user?.user_id || cachedProfile));
  const guest = !user?.user_id;
  const displayName = user?.display_name || '';
  const handle = user?.handle || '';
  const portraitUrl = user?.portrait_url || '';

  useEffect(() => {
    if (guest) {
      setStats(guestStats(span));
      setTrophies([]);
      setProfileReady(true);
      const refresh = () => {
        setStats(guestStats(span));
        setTrophies([]);
      };
      window.addEventListener(SCORE_POSTED, refresh);
      return () => window.removeEventListener(SCORE_POSTED, refresh);
    }
    let cancelled = false;
    const cached = visitRead(user?.user_id, 'profile', span);
    if (cached?.user) {
      setStats(cached.stats || []);
      setTrophies(cached.trophies || []);
      setProfileReady(true);
    } else {
      setProfileReady(false);
    }
    const load = () => {
      fetchProfile(span)
        .then((data) => {
          if (!data?.user) {
            if (!cancelled) setProfileReady(true);
            return;
          }
          visitWrite(user.user_id, 'profile', span, data);
          if (cancelled) return;
          dispatch(setUser(data.user));
          setStats(data.stats || []);
          setTrophies(data.trophies || []);
          setProfileReady(true);
        })
        .catch(() => {
          if (!cancelled) {
            setStats([]);
            setTrophies([]);
            setProfileReady(true);
          }
        });
    };
    load();
    window.addEventListener(SCORE_POSTED, load);
    return () => {
      cancelled = true;
      window.removeEventListener(SCORE_POSTED, load);
    };
  }, [dispatch, span, guest]);

  useEffect(() => {
    if (guest) return undefined;
    let cancelled = false;
    fetchArchivedGroups()
      .then((data) => {
        if (!cancelled) setArchived(data.groups || []);
      })
      .catch(() => {
        if (!cancelled) setArchived([]);
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch, guest]);

  useEffect(() => {
    if (guest) {
      setFriendCount(0);
      return undefined;
    }
    let cancelled = false;
    fetchFriends()
      .then((data) => {
        visitWrite(user.user_id, 'friends', '', data);
        if (!cancelled) setFriendCount((data.friends || []).length);
      })
      .catch(() => {
        if (!cancelled) setFriendCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [guest, user?.user_id]);

  const handleUnarchive = async (groupId) => {
    setPendingId(groupId);
    setArchiveError('');
    try {
      await unarchiveGroup(groupId);
      setArchived((current) => current.filter((group) => group.group_id !== groupId));
    } catch (err) {
      setArchiveError(err.message || 'Could not unarchive the group');
    } finally {
      setPendingId(null);
    }
  };

  const initial = portraitInitial(displayName || handle || 'R');
  const viewingOther = Boolean(routeHandle) && routeHandle !== user?.handle;

  if (viewingOther) {
    return (
      <section data-testid="desk-profile" className="mx-auto w-full max-w-measure pt-space-md">
        <PublicProfile handle={routeHandle} />
      </section>
    );
  }

  return (
    <section data-testid="desk-profile" className="mx-auto w-full max-w-measure pt-space-md">
      <div className="flex items-center justify-between gap-space-sm">
        <h1 className="min-w-0 font-masthead text-headline-lg text-primary text-balance">{guest ? 'Guest' : displayName}</h1>
        <MastheadSlot />
      </div>

      {guest ? (
        <div className="mt-space-lg flex flex-col items-center gap-space-sm border-b-2 border-primary pb-space-lg">
          <div
            aria-hidden="true"
            className="portrait flex h-20 w-20 items-center justify-center border border-primary bg-background font-masthead text-headline-md text-primary"
          >
            {portraitInitial('Guest')}
          </div>
          <Link to="/login" data-track="Log In" className={`${inkButtonClass} w-44 justify-center`}>Log In</Link>
          <Link to="/register" data-track="Create account" className={`${ruleButtonClass} w-44 justify-center`}>Create account</Link>
        </div>
      ) : (
        <>
          <div className="mt-space-lg flex flex-col items-center gap-space-sm border-b-2 border-primary pb-space-lg">
            {portraitUrl ? (
              <img src={portraitUrl} alt="" className="portrait h-20 w-20 border border-primary object-cover" />
            ) : (
              <div
                aria-hidden="true"
                className="portrait flex h-20 w-20 items-center justify-center border border-primary bg-background font-masthead text-headline-md text-primary"
              >
                {initial}
              </div>
            )}
            {handle ? (
              <p className="font-mono text-caption text-muted">{`@${handle}`}</p>
            ) : null}
            <div className="grid w-full grid-cols-2 gap-space-sm">
              <button type="button" data-track="Edit Profile" onClick={() => setEditOpen(true)} className={`${ruleButtonClass} w-full justify-center`}>
                Edit Profile
              </button>
              <button type="button" data-track="Friends" onClick={() => setFriendsOpen(true)} className={`${ruleButtonClass} w-full justify-center`}>
                {`Friends (${friendCount})`}
              </button>
            </div>
            <TrophyCase trophies={trophies} empty />
          </div>

          {archived.length ? (
            <div className="mt-space-lg">
              <p className="font-sans text-kicker uppercase tracking-kicker text-muted">Archived</p>
              <ul className="mt-space-sm border border-border">
                {archived.map((group) => (
                  <li
                    key={group.group_id}
                    className="flex items-center justify-between gap-space-md border-b border-border px-space-sm py-space-sm last:border-b-0"
                  >
                    <span className="font-sans text-body-md text-primary">{group.name}</span>
                    <button
                      type="button"
                      onClick={() => handleUnarchive(group.group_id)}
                      className={ruleButtonClass}
                      disabled={pendingId === group.group_id}
                    >
                      Unarchive
                    </button>
                  </li>
                ))}
              </ul>
              {archiveError ? (
                <p role="alert" className="mt-space-sm font-sans text-body-md text-error">
                  {archiveError}
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      <div className="mt-space-lg">
        <div className="flex flex-wrap items-center justify-between gap-space-sm">
          <h2 className="font-masthead text-headline-md text-primary">Stats</h2>
          <nav aria-label="Stats period" className="inline-flex max-w-full flex-nowrap overflow-x-auto border border-border-strong">
            {PERIODS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={span === item.id}
                data-track={`Stats · ${item.label}`}
                onClick={() => setSpan(item.id)}
                className={`${periodChipClass(span === item.id)} shrink-0`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
        <ScoreChart span={span} timeZone={user?.timezone || clientTimezone()} />
        {!profileReady ? <Loading /> : null}
        {profileReady && stats.length ? (
          <div className="mt-space-md overflow-x-auto border border-border">
            <div className="grid grid-cols-4 gap-space-md border-b-2 border-primary px-space-sm py-space-sm">
              <span className="font-sans text-kicker uppercase tracking-kicker text-muted">Game</span>
              <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">Best Score</span>
              <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">Average Score</span>
              <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">Games Played</span>
            </div>
            <ul>
              {stats.map((game) => {
                const metrics = formatMetrics(game.average_duration_seconds, game.average_hints);
                const detail = [
                  metrics,
                  game.slug === 'redactle' && game.gave_up
                    ? `${game.gave_up} ${game.gave_up === 1 ? 'give-up' : 'give-ups'}`
                    : '',
                ].filter(Boolean).join(' · ');
                return (
                  <li key={game.slug} className="border-b border-border px-space-sm py-space-sm last:border-b-0">
                    <div className="grid grid-cols-4 items-baseline gap-space-md">
                      <span className="flex min-w-0 items-center gap-space-sm font-sans text-body-md text-primary">
                        <GameLogo slug={game.slug} />
                        {game.name}
                      </span>
                      <span className="text-right font-mono text-body-md text-primary">{formatBest(game)}</span>
                      <span className="flex flex-col items-end text-right">
                        <span className="inline-flex items-center justify-end gap-space-xs">
                          <span className="font-mono text-body-md text-primary">{formatAverage(game)}</span>
                          {game.slug === 'redactle' && detail ? (
                            <WeightTip text={detail} label="Redactle details" />
                          ) : null}
                        </span>
                        {game.slug !== 'redactle' && detail ? (
                          <span className="font-mono text-caption text-muted">{detail}</span>
                        ) : null}
                      </span>
                      <span className="text-right font-mono text-body-md text-primary">{game.played}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="mt-space-lg min-w-0">
        <h2 className="font-masthead text-headline-md text-primary">Games</h2>
        <GameArchive timeZone={user?.timezone} />
      </div>

      <EditProfileModal open={editOpen} onClose={() => setEditOpen(false)} />
      <FriendsModal
        open={friendsOpen}
        onClose={() => setFriendsOpen(false)}
        onChanged={(data) => setFriendCount((data?.friends || []).length)}
      />
    </section>
  );
};

export default ProfileDesk;
