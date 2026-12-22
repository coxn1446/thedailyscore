import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ruleButtonClass } from '../Auth/AuthPageLayout';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-inset px-margin py-space-lg" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="blocked-users-title"
        className="flex max-h-full min-h-0 w-full max-w-md flex-col overflow-hidden border border-primary bg-background"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-space-md p-space-lg">
          <h2 id="blocked-users-title" className="font-masthead text-headline-md text-primary">Blocked users</h2>
          <button type="button" aria-label="Close" data-track="Blocked users · Close" onClick={onClose} className="text-primary">
            <CloseMark />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-space-lg pb-space-lg">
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
