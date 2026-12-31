import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthPageLayout, { inkButtonClass, ruleButtonClass } from '../components/Auth/AuthPageLayout';
import LoginForm from '../components/Auth/LoginForm';
import LegalLinks from '../components/Legal/LegalLinks';
import { loginWithPassword } from '../helpers/authHelpers';
import { fetchAuthorize, postConsent } from '../helpers/oauthHelpers';
import { setBeaconUser } from '../helpers/beacon';
import { needsHandle, needsPolicy } from '../helpers/identity';
import { selectAuthLoading, selectIsAuthenticated, selectUser, setUser } from '../store/auth.reducer';
import Loading from '../components/Loading/Loading';

const authorizePath = (params) => `/oauth/authorize?${params.toString()}`;

const OAuthAuthorize = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const user = useSelector(selectUser);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const authLoading = useSelector(selectAuthLoading);
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const next = useMemo(() => authorizePath(params), [params]);

  const load = async () => {
    try {
      const payload = await fetchAuthorize(params);
      setView(payload);
      setError('');
    } catch (err) {
      if (err.payload?.redirect) {
        window.location.assign(err.payload.redirect);
        return;
      }
      setView(null);
      setError(err.message || 'This sign-in request is not valid.');
    }
  };

  useEffect(() => {
    if (authLoading) return undefined;
    load();
    return undefined;
  }, [authLoading, isAuthenticated, params]);

  useEffect(() => {
    if (!view || view.status !== 'needs_handle') return;
    navigate(`/register?next=${encodeURIComponent(next)}`, { replace: true });
  }, [view, navigate, next]);

  const handleLogin = async ({ identifier, password }) => {
    setSigningIn(true);
    try {
      const nextUser = await loginWithPassword(identifier, password);
      dispatch(setUser(nextUser));
      setBeaconUser(nextUser);
    } catch (err) {
      toast.error(err.message || 'Sign in failed');
    } finally {
      setSigningIn(false);
    }
  };

  const decide = async (decision) => {
    if (!view?.csrf || pending) return;
    setPending(true);
    try {
      const result = await postConsent({
        decision,
        csrf: view.csrf,
        response_type: params.get('response_type'),
        client_id: params.get('client_id'),
        redirect_uri: params.get('redirect_uri'),
        scope: params.get('scope'),
        state: params.get('state'),
        code_challenge: params.get('code_challenge'),
        code_challenge_method: params.get('code_challenge_method'),
      });
      if (result.redirect) {
        window.location.assign(result.redirect);
        return;
      }
      setError('Could not finish this sign-in.');
    } catch (err) {
      toast.error(err.message || 'Could not finish this sign-in.');
    } finally {
      setPending(false);
    }
  };

  if (authLoading || (!view && !error) || view?.status === 'needs_handle') {
    return <Loading />;
  }

  if (error) {
    return (
      <AuthPageLayout title="Sign in with The Daily Score">
        <p className="font-sans text-body-md text-primary">{error}</p>
      </AuthPageLayout>
    );
  }

  if (view.status === 'suspended') {
    return (
      <AuthPageLayout title="Sign in with The Daily Score">
        <p className="font-sans text-body-md text-primary">Account is suspended.</p>
      </AuthPageLayout>
    );
  }

  if (view.status === 'signed_out' || !isAuthenticated) {
    return (
      <AuthPageLayout title="Sign in">
        <LoginForm onSubmit={handleLogin} isSubmitting={signingIn} next={next} />
      </AuthPageLayout>
    );
  }

  if (view.status === 'needs_policy' || needsPolicy(user) || needsHandle(user)) {
    return (
      <AuthPageLayout title="Sign in with The Daily Score">
        <p className="font-sans text-body-md text-primary">Agree to the current Terms and Privacy to continue.</p>
      </AuthPageLayout>
    );
  }

  const portrait = view.user?.portrait_url;
  const name = view.user?.display_name || view.user?.handle;

  return (
    <AuthPageLayout title={`Connect ${view.client.name}`}>
      <div className="flex items-center gap-space-md">
        {portrait ? (
          <img src={portrait} alt="" className="portrait h-12 w-12 border border-primary object-cover" />
        ) : (
          <span className="portrait flex h-12 w-12 items-center justify-center border border-primary font-masthead text-headline-md text-primary">
            {(name || '?').slice(0, 1)}
          </span>
        )}
        <div>
          <p className="font-masthead text-headline-md text-primary">{name}</p>
          {view.user?.handle ? (
            <p className="font-sans text-caption text-muted">@{view.user.handle}</p>
          ) : null}
        </div>
      </div>
      <ul className="mt-space-lg list-disc space-y-space-xs pl-space-lg font-sans text-body-md text-primary">
        {(view.facts || []).map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
      <p className="mt-space-md font-sans text-caption text-muted">
        <Link to="/terms" className="underline decoration-primary underline-offset-2 hover:text-secondary">Terms</Link>
        {' · '}
        <Link to="/privacy" className="underline decoration-primary underline-offset-2 hover:text-secondary">Privacy</Link>
      </p>
      <div className="mt-space-lg flex gap-space-sm">
        <button type="button" data-track="OAuth Allow" className={inkButtonClass} disabled={pending} onClick={() => decide('allow')}>
          Allow
        </button>
        <button type="button" data-track="OAuth Deny" className={ruleButtonClass} disabled={pending} onClick={() => decide('deny')}>
          Deny
        </button>
      </div>
      <LegalLinks />
    </AuthPageLayout>
  );
};

export default OAuthAuthorize;
