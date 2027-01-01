import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { useNavigate } from 'react-router-dom';

const EDGE = 24;
const SWIPE = 72;
const EXIT_MS = 280;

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
  sheet = false,
  action = null,
  children = null,
}) => {
  const navigate = useNavigate();
  const overlay = sheet && nativeIos();
  const panelRef = useRef(null);
  const dragRef = useRef(null);
  const closingRef = useRef(false);
  const [entered, setEntered] = useState(!overlay);
  const [dragging, setDragging] = useState(false);

  const finishBack = useCallback(() => {
    goBack(navigate, fallback);
  }, [fallback, navigate]);

  const dismissSheet = useCallback(() => {
    if (!overlay) {
      finishBack();
      return;
    }
    if (closingRef.current) return;
    closingRef.current = true;
    setDragging(false);
    setEntered(false);
    const panel = panelRef.current;
    if (panel) {
      panel.style.transform = '';
      panel.style.transition = '';
    }
    window.setTimeout(() => {
      finishBack();
    }, EXIT_MS);
  }, [finishBack, overlay]);

  useEffect(() => {
    if (!overlay) return undefined;
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, [overlay]);

  useEffect(() => {
    if (!overlay) return undefined;
    const panel = panelRef.current;
    if (!panel) return undefined;

    const onStart = (event) => {
      if (closingRef.current) return;
      const touch = event.touches?.[0];
      if (!touch || touch.clientX > EDGE) {
        dragRef.current = null;
        return;
      }
      dragRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        active: false,
      };
    };

    const onMove = (event) => {
      const drag = dragRef.current;
      const touch = event.touches?.[0];
      if (!drag || !touch || closingRef.current) return;
      const dx = Math.max(0, touch.clientX - drag.x);
      const dy = Math.abs(touch.clientY - drag.y);
      if (!drag.active) {
        if (dx < 8) return;
        if (dy > dx) {
          dragRef.current = null;
          return;
        }
        drag.active = true;
        setDragging(true);
        panel.style.transition = 'none';
      }
      event.preventDefault();
      panel.style.transform = `translateX(${dx}px)`;
    };

    const onEnd = (event) => {
      const drag = dragRef.current;
      dragRef.current = null;
      if (!drag?.active || closingRef.current) {
        setDragging(false);
        return;
      }
      const touch = event.changedTouches?.[0];
      const dx = touch ? Math.max(0, touch.clientX - drag.x) : 0;
      const width = panel.getBoundingClientRect().width || window.innerWidth;
      panel.style.transition = '';
      if (dx > SWIPE || dx > width * 0.35) {
        closingRef.current = true;
        setDragging(false);
        setEntered(false);
        panel.style.transform = '';
        window.setTimeout(() => {
          finishBack();
        }, EXIT_MS);
        return;
      }
      setDragging(false);
      panel.style.transform = '';
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [finishBack, overlay]);

  useEffect(() => {
    if (overlay || !nativeIos()) return undefined;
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
        finishBack();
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
  }, [finishBack, overlay]);

  const button = (
    <button
      type="button"
      data-track="Back"
      onClick={dismissSheet}
      className="block w-full py-space-sm text-left font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
    >
      {label}
    </button>
  );
  const bar = (
    <div className="flex items-center">
      <div className="min-w-0 flex-1">{button}</div>
      {action}
    </div>
  );

  if (!overlay) {
    if (children != null) {
      return (
        <div className={`flex h-full min-h-0 w-full flex-col ${className}`.trim()}>
          <div className={sticky ? 'sticky top-0 z-10 shrink-0 border-b border-border bg-background px-margin pt-safe-top' : 'shrink-0 border-b-2 border-primary'}>
            {bar}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </div>
      );
    }
    if (!sticky) {
      return <div className={`shrink-0 ${className}`.trim()}>{bar}</div>;
    }
    return (
      <div className={`sticky top-0 z-10 shrink-0 border-b border-border bg-background px-margin pt-safe-top ${className}`.trim()}>
        {bar}
      </div>
    );
  }

  return (
    <div className={`relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden ${className}`.trim()}>
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-inset transition-opacity duration-300 ${entered && !dragging ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        ref={panelRef}
        className={`absolute inset-0 z-10 flex flex-col overflow-hidden overscroll-none bg-background shadow-none transition-transform duration-300 ${
          entered ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="shrink-0 border-b-2 border-primary">{bar}</div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export default BackBar;
