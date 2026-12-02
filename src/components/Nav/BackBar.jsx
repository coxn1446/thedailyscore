import React, { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { useNavigate } from 'react-router-dom';

const EDGE = 24;
const SWIPE = 72;

const nativeIos = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';

export const goBack = (navigate, fallback = '/') => {
  const idx = window.history.state?.idx;
  if (typeof idx === 'number' && idx > 0) {
    navigate(-1);
    return;
  }
  if (window.history.length > 1) {
    navigate(-1);
    return;
  }
  navigate(fallback);
};

const BackBar = ({
  fallback = '/',
  sticky = false,
  label = '← Back',
  className = '',
}) => {
  const navigate = useNavigate();

  useEffect(() => {
    if (!nativeIos()) return undefined;
    let startX = null;
    let startY = null;
    const onStart = (event) => {
      const touch = event.touches?.[0];
      if (!touch || touch.clientX > EDGE) {
        startX = null;
        startY = null;
        return;
      }
      startX = touch.clientX;
      startY = touch.clientY;
    };
    const onMove = (event) => {
      if (startX == null) return;
      const touch = event.touches?.[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = Math.abs(touch.clientY - startY);
      if (dx > SWIPE && dy < 48) {
        startX = null;
        startY = null;
        goBack(navigate, fallback);
      }
    };
    const onEnd = () => {
      startX = null;
      startY = null;
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [fallback, navigate]);

  const button = (
    <button
      type="button"
      onClick={() => goBack(navigate, fallback)}
      className="block w-full py-space-sm text-left font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
    >
      {label}
    </button>
  );

  if (!sticky) {
    return <div className={`shrink-0 ${className}`.trim()}>{button}</div>;
  }

  return (
    <div className={`sticky top-0 z-10 shrink-0 border-b border-border bg-background px-margin pt-safe-top ${className}`.trim()}>
      {button}
    </div>
  );
};

export default BackBar;
