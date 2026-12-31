import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import LegalLinks from '../Legal/LegalLinks';
import OAuthButtons from './OAuthButtons';
import { fieldClass, labelClass, primaryButtonClass } from './AuthPageLayout';

const LoginForm = ({ onSubmit, isSubmitting, next }) => {
  const [searchParams] = useSearchParams();
  const nextPath = next || searchParams.get('next') || '';
  const registerTo = nextPath ? `/register?next=${encodeURIComponent(nextPath)}` : '/register';
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    onSubmit({ identifier, password });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-space-md">
      <div>
        <label htmlFor="identifier" className={labelClass}>
          Email or handle
        </label>
        <input
          id="identifier"
          name="identifier"
          autoComplete="username"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          className={fieldClass}
          required
        />
      </div>
      <div>
        <label htmlFor="password" className={labelClass}>
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={fieldClass}
          required
        />
      </div>
      <button type="submit" data-track="Sign in" className={primaryButtonClass} disabled={isSubmitting}>
        Sign in
      </button>
      <p className="text-center font-sans text-caption text-muted">
        <button
          type="button"
          data-track="Forgot password"
          onClick={() => toast('Reach Out to Will')}
          className="underline decoration-primary underline-offset-2 hover:text-secondary"
        >
          Forgot password?
        </button>
      </p>
      <OAuthButtons next={nextPath} />
      <p className="text-center font-sans text-body-md text-primary">
        No account?{' '}
        <Link to={registerTo} data-track="Create account" className="underline decoration-primary underline-offset-2 hover:text-secondary">
          Create one
        </Link>
      </p>
      <LegalLinks />
    </form>
  );
};

export default LoginForm;
