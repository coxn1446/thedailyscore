import React from 'react';
import { Capacitor } from '@capacitor/core';
import toast from 'react-hot-toast';
import { fetchAuthConfig } from '../../helpers/oauthConfig';
import {
  appleLoginUrl,
  googleLoginUrl,
  openSystemBrowserForOAuthStart,
} from '../../helpers/authHelpers';
import appleMark from '../../assets/apple.svg';

const appleButtonClass =
  'oauth-apple-button flex w-full items-center justify-center gap-space-sm border border-primary bg-background px-space-md py-space-sm font-sans text-caption font-bold uppercase tracking-kicker text-primary hover:border-secondary hover:text-secondary';

const GoogleMark = () => (
  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    <path fill="none" d="M0 0h48v48H0z" />
  </svg>
);

const GoogleButtonInner = () => (
  <>
    <div className="gsi-material-button-state" />
    <div className="gsi-material-button-content-wrapper">
      <div className="gsi-material-button-icon">
        <GoogleMark />
      </div>
      <span className="gsi-material-button-contents">Continue with Google</span>
      <span className="hidden" aria-hidden="true">Continue with Google</span>
    </div>
  </>
);

const openNativeProvider = async (href) => {
  try {
    await openSystemBrowserForOAuthStart(href);
  } catch (err) {
    toast.error(err?.message || 'Could not open sign-in');
  }
};

const OAuthButtons = ({ next } = {}) => {
  const [config, setConfig] = React.useState(null);
  const isNative = Capacitor.isNativePlatform();

  React.useEffect(() => {
    let cancelled = false;
    fetchAuthConfig().then((nextConfig) => {
      if (!cancelled) setConfig(nextConfig);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!config) {
    return <div className="min-h-16" data-testid="oauth-buttons-loading" aria-hidden="true" />;
  }
  if (!config.googleClientId && !config.appleClientId) return null;

  const googleHref = googleLoginUrl(next);
  const appleHref = appleLoginUrl(next);

  return (
    <div className="flex flex-col items-center gap-space-sm" data-testid="oauth-buttons">
      {config.googleClientId ? (
        isNative ? (
          <button type="button" className="gsi-material-button" onClick={() => openNativeProvider(googleHref)}>
            <GoogleButtonInner />
          </button>
        ) : (
          <a className="gsi-material-button" href={googleHref}>
            <GoogleButtonInner />
          </a>
        )
      ) : null}
      {config.appleClientId ? (
        isNative ? (
          <button type="button" className={appleButtonClass} onClick={() => openNativeProvider(appleHref)}>
            <img src={appleMark} alt="" aria-hidden="true" className="apple-mark h-5 w-5" />
            Continue with Apple
          </button>
        ) : (
          <a href={appleHref} className={appleButtonClass}>
            <img src={appleMark} alt="" aria-hidden="true" className="apple-mark h-5 w-5" />
            Continue with Apple
          </a>
        )
      ) : null}
    </div>
  );
};

export default OAuthButtons;
