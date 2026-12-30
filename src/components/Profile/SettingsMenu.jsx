import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { inkButtonClass, ruleButtonClass } from '../Auth/AuthPageLayout';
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

const SlideToggle = ({ on, label, disabled, onClick, track }) => (
  <div className="flex items-center justify-between gap-space-md border border-border px-space-sm py-space-sm">
    <span className="font-sans text-body-md text-primary">{label}</span>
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

export const SettingsDialog = ({
  account = true,
  notificationsOn,
  notifyPending,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-inset px-margin py-space-lg" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-settings-title"
        className="flex max-h-[70dvh] min-h-0 w-full max-w-md flex-col overflow-hidden border border-primary bg-background"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-space-md p-space-lg">
          <h2 id="profile-settings-title" className="font-masthead text-headline-md text-primary">Settings</h2>
          <button type="button" aria-label="Close" data-track="Settings · Close" onClick={onClose} className="text-primary">
            <CloseMark />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-space-lg pb-space-lg">
        <div className="flex flex-col gap-space-sm">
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
          <button type="button" data-track="Select Your Games" onClick={onGames} className={`${ruleButtonClass} w-44 justify-center`}>
            Select Your Games
          </button>
          {account ? (
            <>
              <button type="button" data-track="Export CSV" onClick={onExport} className={`${ruleButtonClass} w-44 justify-center`}>
                Export CSV
              </button>
              <button type="button" data-track="Blocked Users" onClick={onBlocked} className={`${ruleButtonClass} w-44 justify-center`}>
                Blocked Users
              </button>
              <button type="button" data-track="Connected games" onClick={onConnected} className={`${ruleButtonClass} w-44 justify-center`}>
                Connected games
              </button>
              <button type="button" data-track="Delete Profile" onClick={onDelete} className={`${ruleButtonClass} w-44 justify-center`}>
                Delete Profile
              </button>
              <button type="button" data-track="Sign Out" onClick={onSignOut} className={`${ruleButtonClass} w-44 justify-center`}>
                Sign Out
              </button>
            </>
          ) : null}
        </div>
        <div className="mt-space-lg flex flex-col items-center gap-space-sm">
          <p className="font-sans text-kicker uppercase tracking-kicker text-muted">Support</p>
          <button type="button" data-track="Support · How to Play" onClick={onHowTo} className={`${ruleButtonClass} w-44 justify-center`}>
            How to Play
          </button>
          <button type="button" data-track="Support · Request a Feature" onClick={onFeature} className={`${ruleButtonClass} w-44 justify-center`}>
            Request A Feature
          </button>
          <button type="button" data-track="Support · Request a Game" onClick={onGame} className={`${ruleButtonClass} w-44 justify-center`}>
            Request A Game
          </button>
          <button type="button" data-track="Support · For Developers" onClick={onDevelopers} className={`${ruleButtonClass} w-44 justify-center`}>
            For Developers
          </button>
          <a
            href="https://www.tiktok.com/@thedailyscore.site"
            target="_blank"
            rel="noreferrer"
            data-track="TikTok"
            className={`${ruleButtonClass} w-44 items-center justify-center gap-space-xs`}
          >
            <TikTokMark className="h-4 w-4" />
            TikTok
          </a>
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
          <button type="button" data-track="Delete account" onClick={onConfirm} disabled={pending} className={inkButtonClass}>
            Delete account
          </button>
          <button type="button" data-track="Delete account · Cancel" onClick={onCancel} disabled={pending} className={ruleButtonClass}>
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
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notifyPending, setNotifyPending] = useState(false);
  const [nightPending, setNightPending] = useState(false);
  const [guestNightOn, setGuestNightOn] = useState(() => guestNight());
  const [supportPanel, setSupportPanel] = useState(null);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [connectedOpen, setConnectedOpen] = useState(false);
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

  if (!open && !gamesOpen && !confirmingDelete && !supportPanel && !blockedOpen && !connectedOpen) return null;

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
          notificationsOn={notificationsOn}
          notifyPending={notifyPending}
          onNotifications={handleNotifications}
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
          lockEscape={Boolean(supportPanel) || blockedOpen || connectedOpen}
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
