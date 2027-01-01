import React from 'react';
import { useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectAuthLoading, selectIsAuthenticated, selectUser } from '../../store/auth.reducer';
import { needsHandle } from '../../helpers/identity';
import Loading from '../Loading/Loading';
import Masthead from './Masthead';
import { MastheadSlotProvider } from './MastheadSlot';
import { MobileTabBar } from '../Nav/DeskNav';

const GUEST_PATHS = new Set([
  '/',
  '/feed',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/accept-policies',
  '/terms',
  '/privacy',
  '/account-deletion',
  '/support',
  '/developers',
  '/oauth/authorize',
]);

const ContentArea = ({ children }) => {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const isLoading = useSelector(selectAuthLoading);
  const user = useSelector(selectUser);
  const { pathname } = useLocation();
  const legal = pathname === '/terms' || pathname === '/privacy' || pathname === '/account-deletion' || pathname === '/support' || pathname === '/developers';
  const oauth = pathname === '/oauth/authorize';
  const desk = pathname === '/'
    || pathname === '/feed'
    || pathname === '/board'
    || pathname === '/profile'
    || pathname.startsWith('/profile/')
    || pathname.startsWith('/post/')
    || pathname.startsWith('/news/');
  const showChrome = !needsHandle(user) && (isAuthenticated || desk);

  if (isLoading) {
    return (
      <div className="app-shell flex items-center justify-center">
        <Loading />
      </div>
    );
  }

  if (!showChrome || legal || oauth) {
    const guestShell = GUEST_PATHS.has(pathname) || pathname.startsWith('/reset-password');
    return (
      <div data-testid="content-pane" className="app-shell">
        <div className={legal ? 'h-full min-h-0' : (guestShell ? 'min-h-dvh' : 'min-h-dvh px-margin py-space-lg')}>
          {children}
        </div>
      </div>
    );
  }

  const fill = pathname === '/'
    || pathname === '/board'
    || pathname === '/messages'
    || pathname.startsWith('/post/')
    || pathname.startsWith('/news/')
    || (pathname.startsWith('/groups') && !pathname.endsWith('/governance'));

  return (
    <MastheadSlotProvider>
      <div data-testid="content-pane" className="app-shell bg-background">
        <Masthead />
        <main className={`flex min-h-0 w-full min-w-0 flex-1 flex-col px-margin py-space-lg md:px-margin-desktop ${fill ? 'overflow-hidden' : 'overflow-x-hidden overflow-y-auto'}`}>
          <div className={fill ? 'flex h-full min-h-0 flex-col' : undefined}>{children}</div>
        </main>
        <MobileTabBar />
      </div>
    </MastheadSlotProvider>
  );
};

export default ContentArea;
