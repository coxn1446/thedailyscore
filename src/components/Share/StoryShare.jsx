import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { inkButtonClass } from '../Auth/AuthPageLayout';
import { CloseMark } from '../Brand/Marks';
import GameLogo from '../Brand/GameLogo';
import instagramLogo from '../../assets/instagram.png';
import { sendBeacon } from '../../helpers/beacon';
import { guestRecap } from '../../helpers/guestCache';
import { fetchRecap } from '../../helpers/scoreHelpers';
import { selectIsAuthenticated } from '../../store/auth.reducer';
import { drawStory, shareStory, storySpec, STORY_STYLES } from '../../helpers/storyCard';

const PERIODS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Week' },
];

const STYLE_CLASS = {
  day: 'border-2 story-day',
  night: 'border-2 story-night',
};

const segmentClass = (active) =>
  `px-space-md py-space-xs font-sans text-caption font-bold uppercase tracking-kicker ${
    active ? 'bg-primary text-on-primary' : 'bg-background text-muted hover:text-primary'
  }`;

const StoryShare = ({ onClose, embedded = false }) => {
  const signedIn = useSelector(selectIsAuthenticated);
  const [period, setPeriod] = useState('today');
  const [style, setStyle] = useState('day');
  const [recap, setRecap] = useState(null);
  const [pending, setPending] = useState(false);
  const spec = storySpec(recap, style);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!signedIn) {
      setRecap(guestRecap(period));
      return undefined;
    }
    let cancelled = false;
    fetchRecap(period)
      .then((data) => {
        if (!cancelled) setRecap(data);
      })
      .catch(() => {
        if (!cancelled) setRecap({ period, games: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [period, signedIn]);

  const share = async () => {
    if (pending) return;
    setPending(true);
    try {
      const canvas = document.createElement('canvas');
      await drawStory(canvas, spec);
      const result = await shareStory(canvas);
      if (result === 'shared' || result === 'downloaded') sendBeacon({ event: 'story_shared' });
      if (result === 'failed') toast.error('Could not share');
    } catch (err) {
      if (err?.name === 'AbortError') return;
      toast.error(err.message || 'Could not share');
    } finally {
      setPending(false);
    }
  };

  const controls = (
    <>
      {embedded ? null : (
        <div className="flex items-start justify-between gap-space-md">
          <h2 className="font-masthead text-headline-md text-primary">Share to Instagram</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="text-primary">
            <CloseMark />
          </button>
        </div>
      )}
      <div className={`${embedded ? '' : 'mt-space-lg '}flex items-end justify-between gap-space-md border-b-2 border-primary pb-space-xs`}>
        <h3 className="font-masthead text-headline-md text-primary">Instagram Story Card</h3>
        <p className="font-mono text-caption text-muted">1080 × 1920</p>
      </div>
      <div className="mt-space-md grid grid-cols-2 gap-space-sm">
        <nav aria-label="Score template" className="grid grid-cols-2 border border-border-strong">
          {PERIODS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={period === item.id}
              onClick={() => setPeriod(item.id)}
              className={segmentClass(period === item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <nav aria-label="Story style" className="grid grid-cols-2 border border-border-strong">
          {Object.entries(STORY_STYLES).map(([id, item]) => (
            <button
              key={id}
              type="button"
              aria-pressed={style === id}
              onClick={() => setStyle(id)}
              className={segmentClass(style === id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
      <div
        data-testid="story-card"
        data-story={style}
        className={`story-preview mt-space-md flex w-full flex-col justify-between p-space-lg ${STYLE_CLASS[style]}`}
      >
        <div className="border-b-2 border-current pb-space-sm text-center">
          {spec.edition ? <p className="font-mono text-caption">{spec.edition}</p> : null}
          <h3 className="mt-space-xs font-masthead text-headline-md">{spec.title}</h3>
          <p className="story-kicker mt-space-xs font-sans text-kicker uppercase tracking-kicker">{spec.kicker}</p>
        </div>
        {spec.lines.length ? (
          <div className="my-auto">
            {spec.rankHeader ? (
              <p className="story-kicker text-right font-sans text-kicker tracking-kicker">{spec.rankHeader}</p>
            ) : null}
            <ul className={`${spec.rankHeader ? 'mt-space-sm' : ''} space-y-space-sm`}>
              {spec.lines.map((line) => (
                <li key={line.slug} className="flex items-center gap-space-sm border border-current px-space-sm py-space-sm">
                  <GameLogo slug={line.slug} />
                  <span className="min-w-0 flex-1 font-sans text-body-md">{line.name}</span>
                  <span className="font-mono text-body-md">{line.line}</span>
                  {line.rank != null ? <span className="font-mono text-body-md">{line.rank}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <h3 className="my-auto text-center font-masthead text-headline-md">Nothing filed.</h3>
        )}
        <p className="border-t border-current pt-space-sm text-center font-sans text-body-md">{spec.footer}</p>
      </div>
      <button type="button" disabled={pending} onClick={share} className={`${inkButtonClass} mt-space-md w-full`}>
        <img src={instagramLogo} alt="" className="mr-space-sm h-4 w-4 object-contain" />
        Share to Instagram
      </button>
    </>
  );

  if (embedded) {
    return <div className="mt-space-lg border-t border-border pt-space-lg">{controls}</div>;
  }

  const dialog = (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-inset px-margin py-space-lg" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Share to Instagram"
        className="w-full max-w-md border border-primary bg-background p-space-lg"
        onClick={(event) => event.stopPropagation()}
      >
        {controls}
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
};

export default StoryShare;
