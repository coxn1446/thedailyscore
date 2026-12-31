import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthPageLayout from '../components/Auth/AuthPageLayout';
import Loading from '../components/Loading/Loading';
import { verifyEmail } from '../helpers/authHelpers';

const VerifyEmail = () => {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    let cancelled = false;
    verifyEmail(searchParams.get('token'))
      .then(() => {
        if (!cancelled) setStatus('done');
      })
      .catch(() => {
        if (!cancelled) setStatus('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  if (status === 'checking') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Loading />
      </div>
    );
  }

  const title = status === 'done' ? 'Email confirmed' : 'Link expired';

  return (
    <AuthPageLayout title={title}>
      {status === 'done' ? (
        <Link to="/" className="font-sans text-body-md underline decoration-primary underline-offset-2 hover:text-secondary">
          Continue
        </Link>
      ) : (
        <Link to="/login" className="font-sans text-body-md underline decoration-primary underline-offset-2 hover:text-secondary">
          Sign in
        </Link>
      )}
    </AuthPageLayout>
  );
};

export default VerifyEmail;
