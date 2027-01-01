import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  dialogBodyClass,
  dialogCloseClass,
  dialogHeaderClass,
  dialogOverlayClass,
  dialogShellClass,
  dialogTitleClass,
  ruleButtonClass,
} from '../Auth/AuthPageLayout';
import { CloseMark } from '../Brand/Marks';
import { fetchBlocks, unblockUser } from '../../helpers/blockHelpers';
import { notifyFriendsChanged } from '../../helpers/friendHelpers';

const nameOf = (person) => person.display_name || person.handle || 'Reader';

const BlockedUsers = ({ open, onClose }) => {
  const [people, setPeople] = useState(null);
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState(null);

  const load = () => {
    fetchBlocks()
      .then((data) => {
        setPeople(data.users || []);
        setError('');
      })
      .catch((err) => setError(err.message || 'Could not load blocked users.'));
  };

  useEffect(() => {
    if (!open) return undefined;
    load();
    return undefined;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const unblock = async (userId) => {
    if (pendingId != null) return;
    const previous = people;
    setPendingId(userId);
    setPeople((current) => (current || []).filter((person) => person.user_id !== userId));
    try {
      await unblockUser(userId);
      notifyFriendsChanged();
    } catch (err) {
      setPeople(previous);
      setError(err.message || 'Could not unblock.');
    } finally {
      setPendingId(null);
    }
  };

  if (!open) return null;

  return (
    <div className={`${dialogOverlayClass} pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]`} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="blocked-users-title"
        className={`${dialogShellClass} max-w-md`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={dialogHeaderClass}>
          <h2 id="blocked-users-title" className={dialogTitleClass}>Blocked users</h2>
          <button type="button" aria-label="Close" data-track="Blocked users · Close" onClick={onClose} className={dialogCloseClass}>
            <CloseMark />
          </button>
        </div>
        <div className={dialogBodyClass}>
          {error ? <p role="alert" className="font-sans text-body-md text-error">{error}</p> : null}
          {people && people.length === 0 ? (
            <h3 className="font-masthead text-headline-md text-primary">No one blocked.</h3>
          ) : null}
          {people && people.length ? (
            <ul>
              {people.map((person) => (
                <li key={person.user_id} className="flex items-center justify-between gap-space-md border-b border-border py-space-sm">
                  <Link to={`/profile/${person.handle}`} className="min-w-0 truncate font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary">
                    {nameOf(person)}
                  </Link>
                  <button
                    type="button"
                    data-track="Unblock"
                    onClick={() => unblock(person.user_id)}
                    className={ruleButtonClass}
                  >
                    Unblock
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default BlockedUsers;
