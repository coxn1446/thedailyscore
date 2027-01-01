import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  dialogBodyClass,
  dialogCloseClass,
  dialogHeaderClass,
  dialogKickerClass,
  dialogListClass,
  dialogOverlayClass,
  dialogRowClass,
  dialogShellClass,
  dialogTitleClass,
  inkButtonClass,
  ruleButtonClass,
} from '../Auth/AuthPageLayout';
import { CloseMark, TikTokMark } from '../Brand/Marks';
import LegalLinks from '../Legal/LegalLinks';
import BlockedUsers from './BlockedUsers';
import ConnectedGames from './ConnectedGames';
import GamePicker from '../Games/GamePicker';
import SupportMenu from '../Support/SupportMenu';
import { markAccountDeleted } from '../../helpers/accountDeleted';
import { logout } from '../../helpers/authHelpers';
import { ensurePushRegistration } from '../../helpers/pushRegistration';
import { guestNight, setGuestNight } from '../../helpers/guestCache';
import { notifyLoginRequired } from '../../helpers/loginRequired';
import { deleteAccount, exportScores, updateProfile } from '../../helpers/profileHelpers';
import { clearUser, selectUser, setUser } from '../../store/auth.reducer';
import { applyNightMode } from '../../utils/nightMode';
import { developersLocation, developersSiteUrl } from '../../helpers/developersHost';

const SlideToggle = ({ on, label, disabled, onClick, track, master = false }) => (
  <div className={`${dialogRowClass} ${master ? 'border-b-2 border-primary bg-inset' : ''}`}>
    <span className={`font-sans text-body-md text-primary ${master ? 'font-bold' : ''}`}>{label}</span>
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      data-track={track || label}
      disabled={disabled}
      onClick={onClick}
      className="relative h-6 w-10 shrink-0 overflow-hidden border border-primary bg-background"
    >
      <span className={`absolute inset-y-0 left-0 w-5 transition-transform ${on ? 'translate-x-full bg-secondary' : 'bg-primary'}`} />
    </button>
  </div>
);

export const NotificationsDialog = ({
  user,
  pending,
  onToggle,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const master = user?.notifications !== false;
  const rows = [
    { key: 'notifications', label: 'All Notifications', on: master },
    { key: 'alert_likes', label: 'Likes', on: master && user?.alert_likes !== false },
    { key: 'alert_comments', label: 'Comments', on: master && user?.alert_comments !== false },
    { key: 'alert_mentions', label: 'Mentions', on: master && user?.alert_mentions !== false },
    { key: 'alert_friends', label: 'Friends', on: master && user?.alert_friends !== false },
    { key: 'remind_daily', label: 'Daily reminder', on: master && user?.remind_daily !== false },
    { key: 'alert_crown', label: 'Crown', on: master && user?.alert_crown !== false },
    { key: 'alert_top_story', label: 'Top stories', on: master && user?.alert_top_story !== false },
  ];

  return (
    <div className={`${dialogOverlayClass} pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]`} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="notification-settings-title"
        className={`${dialogShellClass} max-w-md`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={dialogHeaderClass}>
          <h2 id="notification-settings-title" className={dialogTitleClass}>Notifications</h2>
          <button type="button" aria-label="Close" data-track="Notifications · Close" onClick={onClose} className={dialogCloseClass}>
            <CloseMark />
          </button>
        </div>
        <div className={dialogBodyClass}>
          <div className={dialogListClass}>
            {rows.map((row) => (
              <SlideToggle
                key={row.key}
                label={row.label}
                on={row.on}
                master={row.key === 'notifications'}
                disabled={pending || (row.key !== 'notifications' && !master)}
                onClick={() => onToggle(row.key, !row.on)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const SettingsDialog = ({
  account = true,
  onNotifications,
  nightOn,
  nightPending,
  onNightMode,
  onExport,
  onBlocked,
  onConnected,
  onDelete,
  onSignOut,
  onGames,
  onHowTo,
  onFeature,
  onGame,
  onDevelopers,
  onClose,
  lockEscape = false,
}) => {
  useEffect(() => {
    if (lockEscape) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, lockEscape]);

  return (
    <div className={`${dialogOverlayClass} pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]`} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-settings-title"
        className={`${dialogShellClass} max-w-md`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={dialogHeaderClass}>
          <h2 id="profile-settings-title" className={dialogTitleClass}>Settings</h2>
          <button type="button" aria-label="Close" data-track="Settings · Close" onClick={onClose} className={dialogCloseClass}>
            <CloseMark />
          </button>
        </div>
        <div className={dialogBodyClass}>
        <p className={dialogKickerClass}>Edition & alerts</p>
        <div className={`mt-space-sm ${dialogListClass}`}>
          {account ? (
            <button type="button" data-track="Notifications" onClick={onNotifications} className={dialogRowClass}>
              Notifications
            </button>
          ) : null}
          <SlideToggle
            label="Night mode"
            on={nightOn}
            disabled={nightPending}
            onClick={onNightMode}
          />
        </div>
        <p className={`mt-space-lg ${dialogKickerClass}`}>Data & account</p>
        <div className={`mt-space-sm ${dialogListClass}`}>
          <button type="button" data-track="Select Your Games" onClick={onGames} className={dialogRowClass}>
            Select Your Games
          </button>
          {account ? (
            <>
              <button type="button" data-track="Export CSV" onClick={onExport} className={dialogRowClass}>
                Export CSV
              </button>
              <button type="button" data-track="Blocked Users" onClick={onBlocked} className={dialogRowClass}>
                Blocked Users
              </button>
              <button type="button" data-track="Connected games" onClick={onConnected} className={dialogRowClass}>
                Connected games
              </button>
              <button type="button" data-track="Sign Out" onClick={onSignOut} className={dialogRowClass}>
                Sign Out
              </button>
              <button type="button" data-track="Delete Profile" onClick={onDelete} className={`${dialogRowClass} text-error`}>
                Delete Profile
              </button>
            </>
          ) : null}
        </div>
        <div className="mt-space-lg">
          <p className={dialogKickerClass}>Support</p>
          <div className={`mt-space-sm ${dialogListClass}`}>
          <button type="button" data-track="Support · How to Play" onClick={onHowTo} className={dialogRowClass}>
            How to Play
          </button>
          <button type="button" data-track="Support · Request a Feature" onClick={onFeature} className={dialogRowClass}>
            Request A Feature
          </button>
          <button type="button" data-track="Support · Request a Game" onClick={onGame} className={dialogRowClass}>
            Request A Game
          </button>
          <button type="button" data-track="Support · For Developers" onClick={onDevelopers} className={dialogRowClass}>
            For Developers
          </button>
          <a
            href="https://www.tiktok.com/@thedailyscore.site"
            target="_blank"
            rel="noreferrer"
            data-track="TikTok"
            className={`${dialogRowClass} gap-space-xs`}
          >
            <span className="inline-flex items-center gap-space-xs">
              <TikTokMark className="h-4 w-4" />
              TikTok
            </span>
          </a>
          </div>
        </div>
        <LegalLinks />
        </div>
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
    <div className={`${dialogOverlayClass} pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]`} onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        className={`${dialogShellClass} max-w-md`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={dialogBodyClass}>
        <p className={dialogKickerClass}>The Daily Score</p>
        <h2 id="delete-account-title" className={`mt-space-sm ${dialogTitleClass}`}>
          Delete account
        </h2>
        <p className="mt-space-md font-sans text-body-md text-primary">
          Deleting your account is permanent and cannot be reversed.
        </p>
        <div className="mt-space-lg flex gap-space-sm">
          <button type="button" data-track="Delete account" onClick={onConfirm} disabled={pending} className={inkButtonClass}>
            Delete account
          </button>
          <button type="button" data-track="Delete account · Cancel" onClick={onCancel} disabled={pending} className={ruleButtonClass}>
            Cancel
          </button>
        </div>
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
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notifyPending, setNotifyPending] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [nightPending, setNightPending] = useState(false);
  const [guestNightOn, setGuestNightOn] = useState(() => guestNight());
  const [supportPanel, setSupportPanel] = useState(null);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [connectedOpen, setConnectedOpen] = useState(false);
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

  const handleNotifications = async (key, next) => {
    if (notifyPending || !user) return;
    setNotifyPending(true);
    try {
      if (key === 'notifications' && next && native) {
        const result = await ensurePushRegistration({ request: true });
        if (result !== 'granted') {
          toast.error('Notifications are off.');
          return;
        }
      }
      const data = await updateProfile({ [key]: next });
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

  if (!open && !gamesOpen && !confirmingDelete && !supportPanel && !blockedOpen && !connectedOpen && !notifyOpen) return null;

  const openFeature = () => {
    if (guest) {
      notifyLoginRequired('feature_request');
      return;
    }
    setSupportPanel('feature');
  };

  const openGame = () => {
    if (guest) {
      notifyLoginRequired('game_request');
      return;
    }
    setSupportPanel('game');
  };

  return (
    <>
      {open ? (
        <SettingsDialog
          account={!guest}
          onNotifications={() => setNotifyOpen(true)}
          nightOn={nightOn}
          nightPending={nightPending}
          onNightMode={handleNightMode}
          onExport={handleExport}
          onBlocked={() => setBlockedOpen(true)}
          onConnected={() => setConnectedOpen(true)}
          onDelete={() => setConfirmingDelete(true)}
          onSignOut={handleSignOut}
          onGames={() => {
            setGamesOpen(true);
            onClose();
          }}
          onHowTo={() => setSupportPanel('how')}
          onFeature={openFeature}
          onGame={openGame}
          onDevelopers={() => {
            onClose();
            developersLocation.assign(developersSiteUrl());
          }}
          onClose={onClose}
          lockEscape={Boolean(supportPanel) || blockedOpen || connectedOpen || notifyOpen}
        />
      ) : null}
      {notifyOpen ? (
        <NotificationsDialog
          user={user}
          pending={notifyPending}
          onToggle={handleNotifications}
          onClose={() => setNotifyOpen(false)}
        />
      ) : null}
      {supportPanel ? (
        <SupportMenu
          open
          signedIn={!guest}
          panel={supportPanel}
          onClose={() => setSupportPanel(null)}
        />
      ) : null}
      {gamesOpen ? <GamePicker onClose={() => setGamesOpen(false)} /> : null}
      <BlockedUsers open={blockedOpen} onClose={() => setBlockedOpen(false)} />
      <ConnectedGames open={connectedOpen} onClose={() => setConnectedOpen(false)} />
      {confirmingDelete ? (
        <DeleteAccountDialog pending={deleting} onCancel={closeDelete} onConfirm={handleDelete} />
      ) : null}
    </>
  );
};

export default SettingsMenu;
