import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectIsAuthenticated } from '../../store/auth.reducer';
import { inkButtonClass } from '../Auth/AuthPageLayout';
import { GearMark } from '../Brand/Marks';
import { closeOverlays } from '../Home/GameMenu';
import { DeskNav } from '../Nav/DeskNav';
import SettingsMenu from '../Profile/SettingsMenu';
import { useMastheadSlot } from './MastheadSlot';

const WIDE_NAV = '(min-width: 64rem)';

const useWideNav = () => {
  const [wide, setWide] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia(WIDE_NAV).matches
  ));

  useEffect(() => {
    const media = window.matchMedia(WIDE_NAV);
    const update = () => setWide(media.matches);
    update();
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', update);
      return () => media.removeEventListener('change', update);
    }
    media.addListener(update);
    return () => media.removeListener(update);
  }, []);

  return wide;
};

const DeskActions = ({ wide, signedIn, onSettings }) => {
  const iconClass = wide
    ? 'border border-primary p-space-sm text-primary hover:bg-primary hover:text-on-primary'
    : 'p-space-xs text-primary';
  return (
    <div className="flex shrink-0 items-center gap-space-sm">
      <button type="button" aria-label="Settings" data-track="Settings" onClick={onSettings} className={iconClass}>
        <GearMark />
      </button>
      {signedIn ? null : (
        <Link to="/login" data-track="Log In" className={inkButtonClass}>Log In</Link>
      )}
    </div>
  );
};

const Masthead = () => {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const wide = useWideNav();
  const { node: slot } = useMastheadSlot();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const openSettings = () => {
    closeOverlays();
    setSettingsOpen(true);
  };

  const inline = !wide && slot;
  const actions = (
    <DeskActions
      wide={wide}
      signedIn={isAuthenticated}
      onSettings={openSettings}
    />
  );

  return (
    <header data-testid="masthead" className={`shrink-0 bg-background pt-safe-top ${inline ? '' : 'border-b border-border'}`}>
      {inline ? createPortal(actions, slot) : null}
      {wide || inline ? null : (
        <div data-testid="masthead-actions" className="flex items-center justify-end px-margin py-space-sm md:px-margin-desktop">
          {actions}
        </div>
      )}
      <div
        data-testid="desk-nav-row"
        className="hidden items-center justify-between gap-space-lg px-margin py-space-sm md:px-margin-desktop lg:flex"
      >
        <DeskNav />
        {wide ? actions : null}
      </div>
      <SettingsMenu open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </header>
  );
};

export default Masthead;
