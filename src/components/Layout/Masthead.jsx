import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectIsAuthenticated, selectUser } from '../../store/auth.reducer';
import { clientTimezone } from '../../helpers/identity';
import { editionDateline } from '../../utils/edition';
import { inkButtonClass } from '../Auth/AuthPageLayout';
import { GearMark } from '../Brand/Marks';
import { closeOverlays } from '../Home/GameMenu';
import { DeskNav } from '../Nav/DeskNav';
import SettingsMenu from '../Profile/SettingsMenu';

const Masthead = () => {
  const user = useSelector(selectUser);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const zone = user?.timezone || clientTimezone();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const openSettings = () => {
    closeOverlays();
    setSettingsOpen(true);
  };

  return (
    <header data-testid="masthead" className="shrink-0 border-b border-border bg-background pt-safe-top">
      <div className="flex items-center justify-between gap-space-md bg-inset px-margin py-space-sm md:px-margin-desktop">
        <p className="font-mono text-caption uppercase text-muted">
          <span className="font-sans text-kicker tracking-kicker text-secondary">Edition</span>
          <span className="px-space-sm text-border-strong">|</span>
          <span>{editionDateline(zone)}</span>
        </p>
        <div className="flex items-center gap-space-md">
          <p className="hidden font-sans text-kicker uppercase tracking-kicker text-primary md:block">
            YOUR DAILY GAMES. ONE SCORE.
          </p>
          {isAuthenticated ? (
            <button
              type="button"
              aria-label="Settings"
              onClick={openSettings}
              className="p-space-xs text-primary lg:hidden"
            >
              <GearMark />
            </button>
          ) : (
            <Link to="/login" className={`${inkButtonClass} lg:hidden`}>
              Log In
            </Link>
          )}
        </div>
      </div>
      <div className="hidden px-margin py-space-sm md:px-margin-desktop lg:block">
        <DeskNav />
      </div>
      <SettingsMenu open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </header>
  );
};

export default Masthead;
