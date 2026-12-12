import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectIsAuthenticated, selectUser } from '../../store/auth.reducer';
import { clientTimezone } from '../../helpers/identity';
import { editionDateline } from '../../utils/edition';
import { inkButtonClass } from '../Auth/AuthPageLayout';
import { GearMark, TikTokMark } from '../Brand/Marks';
import { sendBeacon } from '../../helpers/beacon';
import { closeOverlays } from '../Home/GameMenu';
import { DeskNav } from '../Nav/DeskNav';
import SettingsMenu from '../Profile/SettingsMenu';
import SupportMenu from '../Support/SupportMenu';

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

const DeskActions = ({ wide, signedIn, onSettings, onSupport }) => {
  const iconClass = wide
    ? 'border border-primary p-space-sm text-primary hover:bg-primary hover:text-on-primary'
    : 'p-space-xs text-primary';
  return (
    <div className="flex shrink-0 items-center gap-space-sm">
      <a
        href="https://www.tiktok.com/@thedailyscore.site"
        aria-label="TikTok"
        target="_blank"
        rel="noreferrer"
        className={iconClass}
        onClick={() => sendBeacon({ event: 'tiktok_link' })}
      >
        <TikTokMark />
      </a>
      <button type="button" aria-label="Support" onClick={onSupport} className={iconClass}>
        <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center font-masthead text-body-lg leading-none">?</span>
      </button>
      {signedIn ? (
        <button type="button" aria-label="Settings" onClick={onSettings} className={iconClass}>
          <GearMark />
        </button>
      ) : (
        <Link to="/login" className={inkButtonClass}>Log In</Link>
      )}
    </div>
  );
};

const Masthead = () => {
  const user = useSelector(selectUser);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const zone = user?.timezone || clientTimezone();
  const wide = useWideNav();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  const openSettings = () => {
    closeOverlays();
    setSupportOpen(false);
    setSettingsOpen(true);
  };

  const openSupport = () => {
    closeOverlays();
    setSettingsOpen(false);
    setSupportOpen(true);
  };

  const actions = (
    <DeskActions
      wide={wide}
      signedIn={isAuthenticated}
      onSettings={openSettings}
      onSupport={openSupport}
    />
  );

  return (
    <header data-testid="masthead" className="shrink-0 border-b border-border bg-background pt-safe-top">
      <div className="flex items-center justify-between gap-space-md bg-inset px-margin py-space-sm md:px-margin-desktop">
        <p className="font-mono text-caption uppercase text-muted">
          <span className="font-sans text-kicker tracking-kicker text-secondary">Edition</span>
          <span className="px-space-sm text-border-strong">|</span>
          <span>{editionDateline(zone)}</span>
        </p>
        <div data-testid="edition-actions" className="flex items-center gap-space-md">
          <p className="hidden font-sans text-kicker uppercase tracking-kicker text-primary md:block">
            YOUR DAILY GAMES. ONE SCORE.
          </p>
          {wide ? null : actions}
        </div>
      </div>
      <div
        data-testid="desk-nav-row"
        className="hidden items-center justify-between gap-space-lg px-margin py-space-sm md:px-margin-desktop lg:flex"
      >
        <DeskNav />
        {wide ? actions : null}
      </div>
      <SettingsMenu open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <SupportMenu open={supportOpen} signedIn={isAuthenticated} onClose={() => setSupportOpen(false)} />
    </header>
  );
};

export default Masthead;
