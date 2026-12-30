import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthPageLayout from '../components/Auth/AuthPageLayout';
import LegalLinks from '../components/Legal/LegalLinks';
import RegisterForm from '../components/Auth/RegisterForm';
import HandleForm from '../components/Auth/HandleForm';
import { claimHandle, registerWithPassword } from '../helpers/authHelpers';
import { sendBeacon, setBeaconUser } from '../helpers/beacon';
import { markGuestImport } from '../helpers/guestCache';
import { importGuestIntoAccount } from '../helpers/guestImport';
import { clientTimezone, needsHandle } from '../helpers/identity';
import { selectIsAuthenticated, selectUser, setUser } from '../store/auth.reducer';
import { safeInternalPath } from '../utils/internalPath';

const Register = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = safeInternalPath(searchParams.get('next'));
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const user = useSelector(selectUser);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const choosingHandle = isAuthenticated && needsHandle(user);
  const finished = useRef(false);
  const skipAbandon = useRef(isAuthenticated && !needsHandle(user));

  useEffect(() => () => {
    if (finished.current || skipAbandon.current) return;
    sendBeacon({ event: 'register_abandoned', route: '/register' });
  }, []);

  const finish = async (nextUser) => {
    finished.current = true;
    dispatch(setUser(nextUser));
    setBeaconUser(nextUser);
    if (nextUser?.handle) sendBeacon({ event: 'element_click', element: 'Profile Created', route: '/register' });
    markGuestImport(nextUser?.user_id);
    try {
      await importGuestIntoAccount();
    } catch (err) {
      toast.error(err.message || 'Scores stayed on this device');
    }
    navigate(nextPath || '/', { replace: true });
  };

  const handleRegister = async (values) => {
    setIsSubmitting(true);
    try {
      const nextUser = await registerWithPassword({ ...values, timezone: clientTimezone() });
      finish(nextUser);
    } catch (err) {
      sendBeacon({ event: 'register_failed', route: '/register' });
      toast.error(err.message || 'Registration failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClaim = async (values) => {
    setIsSubmitting(true);
    try {
      const nextUser = await claimHandle({ ...values, timezone: clientTimezone() });
      finish(nextUser);
    } catch (err) {
      sendBeacon({ event: 'register_failed', route: '/register' });
      toast.error(err.message || 'Could not save handle');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isAuthenticated && !needsHandle(user)) {
    return <Navigate to={nextPath || '/'} replace />;
  }

  return (
    <AuthPageLayout title={choosingHandle ? 'Choose a handle' : 'Create account'} mark={false}>
      {choosingHandle ? (
        <HandleForm
          displayName={user?.display_name}
          onSubmit={handleClaim}
          isSubmitting={isSubmitting}
        />
      ) : (
        <RegisterForm onSubmit={handleRegister} isSubmitting={isSubmitting} />
      )}
      <LegalLinks />
    </AuthPageLayout>
  );
};

export default Register;
