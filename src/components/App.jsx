import React, { lazy, Suspense, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Routes, Route, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import toast, { Toaster } from 'react-hot-toast';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { clearUser, selectAuthLoading, selectIsAuthenticated, selectUser, setUser } from '../store/auth.reducer';
import { guestNight } from '../helpers/guestCache';
import { applyNightMode } from '../utils/nightMode';
import { completeNativeOAuthSessionHandoff, fetchCurrentUser } from '../helpers/authHelpers';
import { onSessionLost } from '../helpers/sessionClient';
import { needsHandle, needsPolicy } from '../helpers/identity';
import { pathFromIncomingAppUrl, stripOAuthHandoffFromInternalPath } from '../utils/dailyScoreAppUrl';
import { safeInternalPath } from '../utils/internalPath';
import { signedOutLoginTarget } from '../helpers/accountDeleted';
import { noteBackground, noteEntry, sendBeacon, setBeaconUser } from '../helpers/beacon';
import { bindElementTracker, noteTrackerRoute } from '../helpers/elementTracker';
import { notifyLoginRequired } from '../helpers/loginRequired';
import PolicyAcceptanceDialog from './Auth/PolicyAcceptanceDialog';
import ContentArea from './Layout/ContentArea';
import Loading from './Loading/Loading';
import SocketWatcher from './Realtime/SocketWatcher';
import PushWatcher from './Realtime/PushWatcher';

const Home = lazy(() => import('../routes/Home'));
const Feed = lazy(() => import('../routes/Feed'));
const Post = lazy(() => import('../routes/Post'));
const NewsStory = lazy(() => import('../routes/NewsStory'));
const Board = lazy(() => import('../routes/Board'));
const Admin = lazy(() => import('../routes/Admin'));
const Profile = lazy(() => import('../routes/Profile'));
const Notifications = lazy(() => import('../routes/Notifications'));
const RequestGame = lazy(() => import('../routes/RequestGame'));
const Login = lazy(() => import('../routes/Login'));
const Register = lazy(() => import('../routes/Register'));
const ForgotPassword = lazy(() => import('../routes/ForgotPassword'));
const ResetPassword = lazy(() => import('../routes/ResetPassword'));
const VerifyEmail = lazy(() => import('../routes/VerifyEmail'));
const TermsOfService = lazy(() =>
  import('../routes/Legal').then((mod) => ({ default: mod.TermsOfService }))
);
const Privacy = lazy(() => import('../routes/Legal').then((mod) => ({ default: mod.Privacy })));
const AccountDeletion = lazy(() =>
  import('../routes/Legal').then((mod) => ({ default: mod.AccountDeletion }))
);
const Support = lazy(() => import('../routes/Legal').then((mod) => ({ default: mod.Support })));
const DevelopersRedirect = lazy(() => import('../routes/DevelopersRedirect'));
const TrophySealsDev = lazy(() => import('../routes/TrophySealsDev'));
const OAuthAuthorize = lazy(() => import('../routes/OAuthAuthorize'));

const GuestOnlyRoute = ({ children }) => {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const isLoading = useSelector(selectAuthLoading);
  const user = useSelector(selectUser);
  const [searchParams] = useSearchParams();

  if (isLoading) return <Loading />;
  if (isAuthenticated && needsHandle(user)) {
    const next = safeInternalPath(searchParams.get('next'));
    return <Navigate to={next ? `/register?next=${encodeURIComponent(next)}` : '/register'} replace />;
  }
  if (isAuthenticated) {
    const next = safeInternalPath(searchParams.get('next'));
    return <Navigate to={next || '/'} replace />;
  }
  return children;
};

const GuestToastHome = () => {
  useEffect(() => {
    notifyLoginRequired('sign_in_redirect');
  }, []);
  return <Navigate to="/" replace />;
};

const SignInRedirect = () => {
  const location = useLocation();
  useEffect(() => {
    sendBeacon({ event: 'element_click', element: 'Gate Hit', gate: 'sign_in_redirect', route: location.pathname });
  }, [location.pathname]);
  const target = signedOutLoginTarget(location.pathname, location.search);
  return <Navigate to={target.to} replace state={target.state || undefined} />;
};

const ProtectedRoute = ({ children, guest = 'login' }) => {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const isLoading = useSelector(selectAuthLoading);
  const user = useSelector(selectUser);
  const location = useLocation();

  if (isLoading) return <Loading />;
  if (!isAuthenticated) {
    if (guest === 'toast') return <GuestToastHome />;
    return <SignInRedirect />;
  }
  if (needsHandle(user)) return <Navigate to="/register" replace />;
  return children;
};

const HandleGate = ({ children }) => {
  const isLoading = useSelector(selectAuthLoading);
  const user = useSelector(selectUser);
  if (isLoading) return <Loading />;
  if (needsHandle(user)) return <Navigate to="/register" replace />;
  return children;
};

const IndexRoute = () => {
  const isLoading = useSelector(selectAuthLoading);
  const user = useSelector(selectUser);
  if (isLoading) return <Loading />;
  if (needsHandle(user)) return <Navigate to="/register" replace />;
  return <Home />;
};

const App = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useSelector(selectUser);
  const authLoading = useSelector(selectAuthLoading);
  const lastHandledAppUrlRef = useRef(null);

  useEffect(() => bindElementTracker(), []);

  useEffect(() => {
    noteTrackerRoute(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    if (authLoading) return;
    applyNightMode(user ? user.night_mode === true : guestNight());
    setBeaconUser(user);
    sendBeacon({ event: 'route_impression', route: location.pathname });
  }, [authLoading, user, location.pathname]);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return undefined;
    const onHide = () => {
      if (document.visibilityState === 'hidden') sendBeacon({ event: 'visit_ended' });
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  useEffect(() => onSessionLost(() => {
    dispatch(clearUser());
  }), [dispatch]);

  useEffect(() => {
    const loadSession = async () => {
      const nextUser = await fetchCurrentUser();
      if (nextUser) dispatch(setUser(nextUser));
      else dispatch(clearUser());
    };
    loadSession();
  }, [dispatch]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let removed = false;
    let handle = null;

    const handleIncomingAppUrl = async (url) => {
      if (lastHandledAppUrlRef.current === url) return;
      lastHandledAppUrlRef.current = url;
      const path = pathFromIncomingAppUrl(url);
      if (!path) return;

      let handoffToken = null;
      try {
        handoffToken = new URL(url).searchParams.get('oauth_handoff');
      } catch {
        /* ignore */
      }

      if (handoffToken) {
        try {
          const nextUser = await completeNativeOAuthSessionHandoff(handoffToken);
          if (nextUser) {
            dispatch(setUser(nextUser));
            setBeaconUser(nextUser);
          } else {
            dispatch(clearUser());
            setBeaconUser(null);
          }
        } catch {
          dispatch(clearUser());
          setBeaconUser(null);
        }
        try {
          await Browser.close();
        } catch {
          /* Browser may be unavailable in tests */
        }
        const nextPath = stripOAuthHandoffFromInternalPath(path);
        noteEntry({ arrival: 'oauth', arrival_path: nextPath });
        sendBeacon({ event: 'route_impression', route: nextPath });
        navigate(nextPath, { replace: true });
        return;
      }

      noteEntry({ arrival: 'app_link', arrival_path: path });
      sendBeacon({ event: 'route_impression', route: path });
      navigate(path, { replace: true });
    };

    (async () => {
      try {
        const { App: CapApp } = await import('@capacitor/app');
        try {
          const launch = await CapApp.getLaunchUrl();
          if (launch?.url) await handleIncomingAppUrl(launch.url);
        } catch {
          /* getLaunchUrl optional */
        }
        const listener = await CapApp.addListener('appUrlOpen', async ({ url }) => {
          await handleIncomingAppUrl(url);
        });
        const stateListener = await CapApp.addListener('appStateChange', ({ isActive }) => {
          if (!isActive) noteBackground();
        });
        if (removed) {
          listener.remove();
          stateListener.remove();
        } else handle = { remove: () => { listener.remove(); stateListener.remove(); } };
      } catch {
        /* @capacitor/app unavailable outside native builds */
      }
    })();

    return () => {
      removed = true;
      handle?.remove?.();
    };
  }, [dispatch, navigate]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let removed = false;
    let handle = null;

    (async () => {
      try {
        const { PushNotifications } = await import('@capacitor/push-notifications');
        const listener = await PushNotifications.addListener('pushNotificationActionPerformed', (event) => {
          const path = safeInternalPath(event?.notification?.data?.path);
          if (!path) return;
          noteEntry({ arrival: 'push', arrival_path: path });
          sendBeacon({ event: 'route_impression', route: path });
          navigate(path);
        });
        if (removed) listener.remove();
        else handle = listener;
      } catch {
        /* push plugin unavailable outside native builds */
      }
    })();

    return () => {
      removed = true;
      handle?.remove?.();
    };
  }, [navigate]);

  return (
    <>
      {createPortal(
        <Toaster
          position="top-center"
          containerStyle={{
            top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)',
            zIndex: 9999,
          }}
          toastOptions={{
            className: 'toast-host',
            style: {
              background: 'var(--color-background)',
              color: 'var(--color-primary)',
              border: '1px solid var(--color-primary)',
              borderRadius: 0,
              boxShadow: 'none',
              fontFamily: 'var(--font-sans)',
            },
            success: {
              style: {
                background: 'var(--color-primary)',
                color: 'var(--color-on-primary)',
                border: '1px solid var(--color-primary)',
              },
              iconTheme: {
                primary: 'var(--color-on-primary)',
                secondary: 'var(--color-primary)',
              },
            },
            error: {
              style: {
                background: 'var(--color-inset)',
                color: 'var(--color-primary)',
                border: '1px solid var(--color-error)',
              },
              iconTheme: {
                primary: 'var(--color-error)',
                secondary: 'var(--color-inset)',
              },
            },
          }}
        />,
        document.body
      )}
      <SocketWatcher />
      <PushWatcher />
      <ContentArea>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<IndexRoute />} />
            <Route
              path="/feed"
              element={
                <HandleGate>
                  <Feed />
                </HandleGate>
              }
            />
            <Route path="/oauth/authorize" element={<OAuthAuthorize />} />
            <Route
              path="/post/:scoreId"
              element={
                <HandleGate>
                  <Post />
                </HandleGate>
              }
            />
            <Route
              path="/news/:storyKey"
              element={
                <HandleGate>
                  <NewsStory />
                </HandleGate>
              }
            />
            <Route
              path="/login"
              element={
                <GuestOnlyRoute>
                  <Login />
                </GuestOnlyRoute>
              }
            />
            <Route path="/register" element={<Register />} />
            <Route path="/accept-policies" element={<Navigate to="/" replace />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/account-deletion" element={<AccountDeletion />} />
            <Route path="/support" element={<Support />} />
            <Route path="/developers" element={<DevelopersRedirect />} />
            <Route
              path="/board"
              element={
                <HandleGate>
                  <Board />
                </HandleGate>
              }
            />
            <Route path="/groups" element={<Navigate to="/board" replace />} />
            <Route path="/groups/*" element={<Navigate to="/board" replace />} />
            <Route path="/messages" element={<Navigate to="/board" replace />} />
            <Route path="/join/:token" element={<Navigate to="/board" replace />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <Admin />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile/:handle"
              element={
                <HandleGate>
                  <Profile />
                </HandleGate>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute guest="toast">
                  <Notifications />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <HandleGate>
                  <Profile />
                </HandleGate>
              }
            />
            <Route
              path="/request-game"
              element={
                <ProtectedRoute>
                  <RequestGame />
                </ProtectedRoute>
              }
            />
            <Route path="/dev/trophy-seals" element={<TrophySealsDev />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ContentArea>
      {needsPolicy(user) && !needsHandle(user) ? <PolicyAcceptanceDialog /> : null}
    </>
  );
};

export default App;
