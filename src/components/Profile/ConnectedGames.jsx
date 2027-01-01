import React, { useEffect, useState } from 'react';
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
import { disconnectGrant, fetchGrants } from '../../helpers/oauthHelpers';

const ConnectedGames = ({ open, onClose }) => {
  const [grants, setGrants] = useState(null);
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState(null);

  const load = () => {
    fetchGrants()
      .then((data) => {
        setGrants(data.grants || []);
        setError('');
      })
      .catch((err) => setError(err.message || 'Could not load connected games.'));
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

  const disconnect = async (clientId) => {
    if (pendingId != null) return;
    const previous = grants;
    setPendingId(clientId);
    setGrants((current) => (current || []).filter((grant) => grant.client_id !== clientId));
    try {
      await disconnectGrant(clientId);
    } catch (err) {
      setGrants(previous);
      setError(err.message || 'Could not disconnect.');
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
        aria-labelledby="connected-games-title"
        className={`${dialogShellClass} max-w-md`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={dialogHeaderClass}>
          <h2 id="connected-games-title" className={dialogTitleClass}>Connected games</h2>
          <button type="button" aria-label="Close" data-track="Connected games · Close" onClick={onClose} className={dialogCloseClass}>
            <CloseMark />
          </button>
        </div>
        <div className={dialogBodyClass}>
          {error ? <p role="alert" className="font-sans text-body-md text-error">{error}</p> : null}
          {grants && grants.length === 0 ? (
            <h3 className="font-masthead text-headline-md text-primary">No connected games.</h3>
          ) : null}
          {grants && grants.length ? (
            <ul>
              {grants.map((grant) => (
                <li key={grant.client_id} className="flex items-center justify-between gap-space-md border-b border-border py-space-sm">
                  <span className="min-w-0 truncate font-sans text-body-md text-primary">{grant.name}</span>
                  <button
                    type="button"
                    data-track="Disconnect"
                    onClick={() => disconnect(grant.client_id)}
                    className={ruleButtonClass}
                  >
                    Disconnect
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

export default ConnectedGames;
