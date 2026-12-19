import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { CheckMark, CloseMark } from '../Brand/Marks';
import { inkButtonClass, labelClass } from '../Auth/AuthPageLayout';
import CaptionField from './CaptionField';
import { sendBeacon } from '../../helpers/beacon';
import { fileGuestScore } from '../../helpers/guestCache';
import { clientTimezone } from '../../helpers/identity';
import { notifyLoginRequired } from '../../helpers/loginRequired';
import { SCORE_POSTED, postScore, previewScore } from '../../helpers/scoreHelpers';
import { selectIsAuthenticated } from '../../store/auth.reducer';
import { reportBug } from '../../helpers/bugHelpers';

const linkClass =
  'font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary';

const rowButtonClass = (ready) =>
  `inline-flex w-full items-center justify-center gap-space-xs px-space-sm py-space-sm font-sans text-caption font-bold uppercase tracking-kicker ${
    ready ? 'bg-primary text-on-primary hover:bg-secondary' : 'bg-module text-muted'
  }`;

const PasteError = ({ message, signedIn, onReport }) => {
  if (!message) return null;
  if (message === 'Unrecognized result') {
    return (
      <p role="alert" className="mt-space-sm font-sans text-body-md text-error">
        Game not recognized.{' '}
        {signedIn ? (
          <Link to="/request-game" data-track="Request a game" className={linkClass}>
            Submit a request for a new game?
          </Link>
        ) : (
          <button type="button" data-track="Request a game" onClick={() => notifyLoginRequired('game_request')} className={linkClass}>
            Submit a request for a new game?
          </button>
        )}
        {' '}
        <button type="button" data-track="Report a bug" onClick={signedIn ? onReport : () => notifyLoginRequired('bug_report')} className={linkClass}>
          Report a bug
        </button>
      </p>
    );
  }
  return (
    <p role="alert" className="mt-space-sm font-sans text-body-md text-error">
      {message}
    </p>
  );
};

const PasteModal = ({ onClose, onPosted }) => {
  const signedIn = useSelector(selectIsAuthenticated);
  const [paste, setPaste] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [caption, setCaption] = useState('');
  const [captionOpen, setCaptionOpen] = useState(false);
  const pasteRef = useRef(paste);
  const captionRef = useRef(null);
  pasteRef.current = paste;

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const post = async () => {
    if (pending) return;
    const raw = pasteRef.current;
    if (!raw.trim()) {
      toast.error('Paste a result.');
      return;
    }
    const note = caption.trim();
    setPending(true);
    setError('');
    try {
      const data = await previewScore(raw, clientTimezone());
      const saved = signedIn
        ? await postScore(raw, [], undefined, note)
        : fileGuestScore(raw, data, new Date(), note);
      const filed = Array.isArray(saved?.results) && saved.results.length ? saved.results : [saved];
      if (signedIn && !saved?.updated) {
        const scoreId = Number(saved?.score_id);
        const slug = saved?.game?.slug || data?.game?.slug || '';
        if (scoreId) sendBeacon({ event: 'element_click', element: 'Score Posted', score_id: scoreId, game_slug: slug || undefined, route: '/board' });
      } else if (!signedIn && !saved?.updated) {
        const slug = data?.game?.slug || saved?.game?.slug || '';
        sendBeacon({ event: 'element_click', element: 'Guest Score Filled', game_slug: slug || undefined, route: '/board' });
      }
      const personal = saved?.personal || {};
      const ranked = signedIn && saved?.global_rank != null;
      if (personal.best_all) toast.success('Best all time.');
      else if (personal.best_week) toast.success('Best this week.');
      else if (!ranked) toast.success('Saved');
      if (signedIn && saved?.global_rank != null) toast.success(`Rank ${saved.global_rank}`);
      const unlocked = Array.isArray(saved?.trophies_awarded) ? saved.trophies_awarded : [];
      unlocked.forEach((trophy) => {
        if (trophy?.title) toast.success(`Trophy: ${trophy.title}.`);
      });
      filed.forEach((row) => {
        const slug = row?.slug || row?.game?.slug || data?.game?.slug || '';
        if (slug) window.dispatchEvent(new CustomEvent(SCORE_POSTED, { detail: { slug } }));
      });
      if (onPosted) onPosted(saved);
      onClose();
    } catch (err) {
      setError(err.message || 'Could not post');
    } finally {
      setPending(false);
    }
  };

  const report = async () => {
    if (pending) return;
    setPending(true);
    try {
      await reportBug(error || 'Unrecognized result', paste);
      toast.success('Sent');
    } catch (err) {
      toast.error(err.message || 'Could not send');
    } finally {
      setPending(false);
    }
  };

  const hasPaste = paste.trim().length > 0;
  const canPost = hasPaste && !pending;

  const dialog = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-inset p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="paste-score-title"
        className="flex max-h-full min-h-0 w-full max-w-md flex-col overflow-hidden border border-primary bg-background"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-space-md p-space-lg">
          <h2 id="paste-score-title" className="font-masthead text-headline-md text-primary">Paste Score</h2>
          <button type="button" aria-label="Close" data-track="Paste Score · Close" onClick={onClose} className="text-primary">
            <CloseMark />
          </button>
        </div>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            post();
          }}
        >
          <div className="min-h-0 overflow-y-auto overscroll-contain px-space-lg pb-space-lg">
            <div className="border border-border-strong bg-background focus-within:border-primary">
              <textarea
                id="board-result-paste"
                aria-label="Result"
                value={paste}
                onChange={(event) => {
                  const next = event.target.value;
                  setPaste(next);
                  if (!next.trim()) {
                    setCaption('');
                    setCaptionOpen(false);
                  }
                  if (error) setError('');
                }}
                spellCheck={false}
                autoCapitalize="off"
                rows={4}
                placeholder="copy and paste your score from any daily game here."
                className="w-full resize-none bg-background px-space-sm pt-space-sm font-mono text-base text-primary outline-none"
              />
              {hasPaste && captionOpen ? (
                <div className="border-t border-border px-space-sm py-space-sm">
                  <label htmlFor="board-score-caption" className={labelClass}>Caption</label>
                  <CaptionField
                    ref={captionRef}
                    id="board-score-caption"
                    value={caption}
                    onChange={setCaption}
                  />
                </div>
              ) : null}
              <div className="flex items-center gap-space-sm border-t border-border px-space-sm py-space-sm">
                {hasPaste ? (
                  <button
                    type="button"
                    data-track="Add caption"
                    onClick={() => {
                      if (pending) return;
                      setCaptionOpen(true);
                    }}
                    className={`${rowButtonClass(!pending)} min-w-0 flex-1 whitespace-normal text-center`}
                  >
                    Add caption
                  </button>
                ) : null}
                <button
                  type="submit"
                  data-track="Post"
                  onClick={(event) => {
                    if (canPost || pending) return;
                    event.preventDefault();
                    toast.error('Paste a result.');
                  }}
                  className={`${rowButtonClass(canPost)} min-w-0 flex-1`}
                >
                  Post
                  <CheckMark className="h-4 w-4" />
                </button>
              </div>
            </div>
            <PasteError message={error} signedIn={signedIn} onReport={report} />
            <button type="button" data-track="Paste Score · Done" onClick={onClose} className={`${inkButtonClass} mt-space-lg`}>
              Done
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
};

export default PasteModal;
