import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { inkButtonClass, ruleButtonClass } from '../Auth/AuthPageLayout';
import { CloseMark } from '../Brand/Marks';
import GamePicker from '../Games/GamePicker';
import GameArchive from './GameArchive';
import { markAccountDeleted } from '../../helpers/accountDeleted';
import { logout } from '../../helpers/authHelpers';
import { ensurePushRegistration } from '../../helpers/pushRegistration';
import { guestNight, setGuestNight } from '../../helpers/guestCache';
import { deleteAccount, exportScores, updateProfile } from '../../helpers/profileHelpers';
import { clearUser, selectUser, setUser } from '../../store/auth.reducer';
import { applyNightMode } from '../../utils/nightMode';

const SlideToggle = ({ on, label, disabled, onClick }) => (
  <div className="flex items-center justify-between gap-space-md border border-border px-space-sm py-space-sm">
    <span className="font-sans text-body-md text-primary">{label}</span>
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="relative h-6 w-10 shrink-0 overflow-hidden border border-primary bg-background"
    >
      <span className={`absolute inset-y-0 left-0 w-5 transition-transform ${on ? 'translate-x-full bg-secondary' : 'bg-primary'}`} />
    </button>
  </div>
);

export const SettingsDialog = ({
  account = true,
  notificationsOn,
  notifyPending,
  onNotifications,
  nightOn,
  nightPending,
  onNightMode,
  onExport,
  onDelete,
  onSignOut,
  onGames,
  onArchive,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-inset px-margin" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-settings-title"
        className="w-full max-w-md border border-primary bg-background p-space-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-space-md">
          <h2 id="profile-settings-title" className="font-masthead text-headline-md text-primary">Settings</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="text-primary">
            <CloseMark />
          </button>
        </div>
        <div className="mt-space-lg flex flex-col gap-space-sm">
          {account ? (
            <SlideToggle
              label="Notifications"
              on={notificationsOn}
              disabled={notifyPending}
              onClick={onNotifications}
            />
          ) : null}
          <SlideToggle
            label="Night mode"
            on={nightOn}
            disabled={nightPending}
            onClick={onNightMode}
          />
        </div>
        <div className="mt-space-lg flex flex-col items-center gap-space-sm">
          <button type="button" onClick={onGames} className={`${ruleButtonClass} w-44 justify-center`}>
            Select Your Games
          </button>
          <button type="button" onClick={onArchive} className={`${ruleButtonClass} w-44 justify-center`}>
            Game Archive
          </button>
          {account ? (
            <>
              <button type="button" onClick={onExport} className={`${ruleButtonClass} w-44 justify-center`}>
                Export CSV
              </button>
              <button type="button" onClick={onDelete} className={`${ruleButtonClass} w-44 justify-center`}>
                Delete Profile
              </button>
              <button type="button" onClick={onSignOut} className={`${ruleButtonClass} w-44 justify-center`}>
                Sign Out
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export const GameArchiveDialog = ({ timeZone, onClose }) => {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-inset px-margin" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-archive-title"
        className="max-h-[85dvh] w-full max-w-md overflow-y-auto border border-primary bg-background p-space-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-space-md">
          <h2 id="game-archive-title" className="font-masthead text-headline-md text-primary">Game Archive</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="text-primary">
            <CloseMark />
          </button>
        </div>
        <GameArchive timeZone={timeZone} />
      </div>
    </div>
  );
};

export const DeleteAccountDialog = ({ pending, onCancel, onConfirm }) => {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-inset px-margin" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        className="w-full max-w-md border border-primary bg-background p-space-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="font-sans text-kicker uppercase tracking-kicker text-secondary">The Daily Score</p>
        <h2 id="delete-account-title" className="mt-space-sm font-masthead text-headline-md text-primary">
          Delete account
        </h2>
        <p className="mt-space-md font-sans text-body-md text-primary">
          Deleting your account is permanent and cannot be reversed.
        </p>
        <div className="mt-space-lg flex gap-space-sm">
          <button type="button" onClick={onConfirm} disabled={pending} className={inkButtonClass}>
            Delete account
          </button>
          <button type="button" onClick={onCancel} disabled={pending} className={ruleButtonClass}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

const SettingsMenu = ({ open, onClose }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector(selectUser);
  const guest = !user?.user_id;
  const native = Capacitor.isNativePlatform();
  const [gamesOpen, setGamesOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notifyPending, setNotifyPending] = useState(false);
  const [nightPending, setNightPending] = useState(false);
  const [guestNightOn, setGuestNightOn] = useState(() => guestNight());
  const notificationsOn = user?.notifications !== false;
  const nightOn = guest ? guestNightOn : user?.night_mode === true;

  useEffect(() => {
    if (guest) setGuestNightOn(guestNight());
  }, [guest, open]);

  const handleExport = async () => {
    try {
      await exportScores();
    } catch (err) {
      toast.error(err.message || 'Could not export scores');
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      markAccountDeleted();
      dispatch(clearUser());
      navigate('/login', { replace: true, state: { accountDeleted: true } });
    } catch (err) {
      toast.error(err.message || 'Could not delete account');
      setDeleting(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    dispatch(clearUser());
    onClose();
  };

  const handleNightMode = async () => {
    if (guest) {
      const next = !guestNightOn;
      setGuestNight(next);
      setGuestNightOn(next);
      applyNightMode(next);
      return;
    }
    if (nightPending || !user) return;
    const next = !nightOn;
    const previous = user;
    setNightPending(true);
    dispatch(setUser({ ...user, night_mode: next }));
    try {
      const data = await updateProfile({ night_mode: next });
      if (data?.user) dispatch(setUser(data.user));
    } catch (err) {
      dispatch(setUser(previous));
      toast.error(err.message || 'Could not save');
    } finally {
      setNightPending(false);
    }
  };

  const handleNotifications = async () => {
    if (notifyPending) return;
    const next = !notificationsOn;
    setNotifyPending(true);
    try {
      if (next && native) {
        const result = await ensurePushRegistration({ request: true });
        if (result !== 'granted') {
          toast.error('Notifications are off.');
          return;
        }
      }
      const data = await updateProfile({ notifications: next });
      if (data?.user) dispatch(setUser(data.user));
    } catch (err) {
      toast.error(err.message || 'Could not save');
    } finally {
      setNotifyPending(false);
    }
  };

  const closeDelete = () => {
    if (!deleting) setConfirmingDelete(false);
  };

  if (!open && !gamesOpen && !archiveOpen && !confirmingDelete) return null;

  return (
    <>
      {open ? (
        <SettingsDialog
          account={!guest}
          notificationsOn={notificationsOn}
          notifyPending={notifyPending}
          onNotifications={handleNotifications}
          nightOn={nightOn}
          nightPending={nightPending}
          onNightMode={handleNightMode}
          onExport={handleExport}
          onDelete={() => setConfirmingDelete(true)}
          onSignOut={handleSignOut}
          onGames={() => {
            setGamesOpen(true);
            onClose();
          }}
          onArchive={() => {
            setArchiveOpen(true);
            onClose();
          }}
          onClose={onClose}
        />
      ) : null}
      {gamesOpen ? <GamePicker onClose={() => setGamesOpen(false)} /> : null}
      {archiveOpen ? (
        <GameArchiveDialog timeZone={user?.timezone} onClose={() => setArchiveOpen(false)} />
      ) : null}
      {confirmingDelete ? (
        <DeleteAccountDialog pending={deleting} onCancel={closeDelete} onConfirm={handleDelete} />
      ) : null}
    </>
  );
};

export default SettingsMenu;
