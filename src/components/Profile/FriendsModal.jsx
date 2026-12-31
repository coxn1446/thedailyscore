import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  dialogCloseClass,
  dialogHeaderClass,
  dialogOverlayClass,
  dialogShellClass,
  dialogTitleClass,
  fieldClass,
  inkButtonClass,
  ruleButtonClass,
} from '../Auth/AuthPageLayout';
import { CloseMark } from '../Brand/Marks';
import {
  acceptFriend,
  declineFriend,
  fetchFriends,
  notifyFriendsChanged,
  removeFriend,
  requestFriend,
  searchFriends,
} from '../../helpers/friendHelpers';
import { visitRead, visitWrite } from '../../utils/visitCache';
import { useSelector } from 'react-redux';
import { selectUser } from '../../store/auth.reducer';

const actionLabel = (relation) => {
  if (relation === 'friends') return 'Remove Friend';
  if (relation === 'outgoing') return 'Request Pending';
  if (relation === 'incoming') return 'Accept';
  return 'Send Friend Request';
};

const FriendsModal = ({ open, onClose, onChanged }) => {
  const user = useSelector(selectUser);
  const [desk, setDesk] = useState(() => visitRead(user?.user_id, 'friends') || null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const rememberDesk = (data) => {
    setDesk(data);
    visitWrite(user?.user_id, 'friends', '', data);
    onChanged?.(data);
  };

  const load = () => {
    fetchFriends()
      .then((data) => {
        rememberDesk(data);
      })
      .catch((err) => setError(err.message || 'Could not load friends.'));
  };

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    const cached = visitRead(user?.user_id, 'friends');
    if (cached) setDesk(cached);
    fetchFriends()
      .then((data) => {
        visitWrite(user?.user_id, 'friends', '', data);
        if (!cancelled) setDesk(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load friends.');
      });
    return () => {
      cancelled = true;
    };
  }, [open, user?.user_id]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const queryText = query.trim().replace(/^@+/, '');
    if (!queryText) {
      setResults([]);
      return undefined;
    }
    let cancelled = false;
    searchFriends(queryText)
      .then((data) => {
        if (!cancelled) setResults(data.users || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not search.');
      });
    return () => {
      cancelled = true;
    };
  }, [query, open]);

  const run = async (work, optimistic) => {
    if (pending) return;
    const previousDesk = desk;
    const previousResults = results;
    if (optimistic) optimistic();
    setPending(true);
    setError('');
    try {
      await work();
      notifyFriendsChanged();
      load();
      if (query.trim()) {
        const data = await searchFriends(query.trim().replace(/^@+/, ''));
        setResults(data.users || []);
      }
    } catch (err) {
      setDesk(previousDesk);
      setResults(previousResults);
      if (previousDesk) visitWrite(user?.user_id, 'friends', '', previousDesk);
      setError(err.message || 'Could not update friends.');
    } finally {
      setPending(false);
    }
  };

  const runForPerson = (person) => {
    if (person.relation === 'friends') {
      return run(() => removeFriend(person.friendship_id), () => {
        rememberDesk({
          ...(desk || {}),
          friends: (desk?.friends || []).filter((row) => row.friendship_id !== person.friendship_id),
        });
      });
    }
    if (person.relation === 'incoming') {
      return run(() => acceptFriend(person.friendship_id), () => {
        rememberDesk({
          ...(desk || {}),
          incoming: (desk?.incoming || []).filter((row) => row.friendship_id !== person.friendship_id),
          friends: [...(desk?.friends || []), person],
        });
        setResults((current) => current.map((row) => (
          row.user_id === person.user_id ? { ...row, relation: 'friends' } : row
        )));
      });
    }
    if (person.relation === 'none') {
      return run(() => requestFriend(person.handle), () => {
        setResults((current) => current.map((row) => (
          row.user_id === person.user_id ? { ...row, relation: 'outgoing' } : row
        )));
      });
    }
    return undefined;
  };

  if (!open) return null;

  const searching = Boolean(query.trim());
  const rows = searching
    ? results
    : [
      ...(desk?.friends || []).map((person) => ({ ...person, relation: 'friends' })),
      ...(desk?.outgoing || []).map((person) => ({ ...person, relation: 'outgoing' })),
      ...(desk?.incoming || []).map((person) => ({ ...person, relation: 'incoming' })),
    ];

  return (
    <div className={dialogOverlayClass} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="friends-title"
        className={`${dialogShellClass} max-w-md`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={dialogHeaderClass}>
          <h2 id="friends-title" className={dialogTitleClass}>Friends</h2>
          <button type="button" aria-label="Close" onClick={onClose} className={dialogCloseClass}>
            <CloseMark />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col p-space-lg">
        <label className="block shrink-0">
          <span className="font-sans text-kicker uppercase tracking-kicker text-muted">Search</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="handle"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className={fieldClass}
          />
        </label>
        {error ? (
          <p role="alert" className="mt-space-sm shrink-0 font-sans text-body-md text-error">
            {error}
          </p>
        ) : null}
        <div className="mt-space-md min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {rows.length ? (
            <ul>
              {rows.map((person) => {
                const relation = person.relation || 'none';
                const active = relation === 'none' || relation === 'incoming' || relation === 'friends';
                return (
                  <li
                    key={person.friendship_id || person.user_id}
                    className="flex items-center justify-between gap-space-md border-b border-border py-space-sm"
                  >
                    <Link
                      to={`/profile/${person.handle}`}
                      onClick={onClose}
                      className="min-w-0 font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
                    >
                      {person.display_name || person.handle}
                    </Link>
                    <span className="inline-flex shrink-0 gap-space-sm">
                      {relation === 'incoming' ? (
                        <button
                          type="button"
                          onClick={() => run(() => declineFriend(person.friendship_id), () => {
                            rememberDesk({
                              ...(desk || {}),
                              incoming: (desk?.incoming || []).filter((row) => row.friendship_id !== person.friendship_id),
                            });
                            setResults((current) => current.map((row) => (
                              row.user_id === person.user_id ? { ...row, relation: 'none' } : row
                            )));
                          })}
                          className={ruleButtonClass}
                        >
                          Decline
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={!active}
                        onClick={() => runForPerson(person)}
                        className={relation === 'none' || relation === 'incoming' ? inkButtonClass : ruleButtonClass}
                      >
                        {actionLabel(relation)}
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <h3 className="font-masthead text-headline-md text-primary">
              {searching ? 'No matches.' : 'No friends yet.'}
            </h3>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};

export default FriendsModal;
