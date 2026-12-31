import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import CopyModal from './CopyModal';
import { CheckMark, CopyMark } from '../Brand/Marks';
import GameMenu from './GameMenu';
import { MastheadSlot } from '../Layout/MastheadSlot';
import { inkButtonClass, labelClass, ruleButtonClass } from '../Auth/AuthPageLayout';
import CaptionField from './CaptionField';
import { sendBeacon } from '../../helpers/beacon';
import { fileGuestScore, guestTodayPayload } from '../../helpers/guestCache';
import { clientTimezone } from '../../helpers/identity';
import { notifyLoginRequired } from '../../helpers/loginRequired';
import { SCORE_POSTED, fetchTodayScores, postScore, previewScore } from '../../helpers/scoreHelpers';
import { selectIsAuthenticated } from '../../store/auth.reducer';
import { reportBug } from '../../helpers/bugHelpers';

const PASTE_KEY = 'ds:pending-paste';

const linkClass =
  'font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary';

const savedPaste = () => {
  try {
    return sessionStorage.getItem(PASTE_KEY) || '';
  } catch {
    return '';
  }
};

const PasteError = ({ message, signedIn, onReport }) => {
  if (!message) return null;
  if (message === 'Unrecognized result') {
    return (
      <p role="alert" className="mt-space-sm border-l-2 border-error bg-inset px-space-sm py-space-sm font-sans text-body-md text-error">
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
    <p role="alert" className="mt-space-sm border-l-2 border-error bg-inset px-space-sm py-space-sm font-sans text-body-md text-error">
      {message}
    </p>
  );
};

const quietButtonClass =
  'inline-flex w-full items-center justify-center gap-space-xs bg-module px-space-sm py-space-sm font-sans text-caption font-bold uppercase tracking-kicker text-muted';

const secondaryButtonClass = `${ruleButtonClass} w-full justify-center gap-space-xs`;

const primaryButtonClass = `${inkButtonClass} w-full justify-center gap-space-xs`;

const PasteDesk = ({ onPosted, games = [], onOpenGame }) => {
  const signedIn = useSelector(selectIsAuthenticated);
  const [paste, setPaste] = useState(savedPaste);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [today, setToday] = useState(null);
  const [filedSlugs, setFiledSlugs] = useState([]);
  const [caption, setCaption] = useState('');
  const [captionOpen, setCaptionOpen] = useState(false);
  const actionRef = useRef(() => {});
  const filedRef = useRef(false);
  const abandonRef = useRef(false);
  const pasteRef = useRef(paste);
  const previewRef = useRef(null);
  const captionRef = useRef(null);
  pasteRef.current = paste;
  const scores = Array.isArray(today?.scores) ? today.scores : [];

  const rememberToday = (data) => {
    const filed = Array.isArray(data?.scores) ? data.scores : [];
    setToday({ on: data?.on || '', scores: filed });
    setFiledSlugs(filed.map((row) => row.slug).filter(Boolean));
  };

  const loadToday = () => {
    if (!signedIn) {
      rememberToday(guestTodayPayload());
      return Promise.resolve();
    }
    return fetchTodayScores().then((data) => {
      rememberToday(data);
    });
  };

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
      previewRef.current = data;
      const saved = signedIn
        ? await postScore(raw, [], undefined, note)
        : fileGuestScore(raw, data, new Date(), note);
      filedRef.current = true;
      const filed = Array.isArray(saved?.results) && saved.results.length ? saved.results : [saved];
      if (signedIn && !saved?.updated) {
        const scoreId = Number(saved?.score_id);
        const slug = saved?.game?.slug || data?.game?.slug || '';
        if (scoreId) sendBeacon({ event: 'element_click', element: 'Score Posted', score_id: scoreId, game_slug: slug || undefined, route: '/' });
      } else if (!signedIn && !saved?.updated) {
        const slug = data?.game?.slug || saved?.game?.slug || '';
        sendBeacon({ event: 'element_click', element: 'Guest Score Filled', game_slug: slug || undefined, route: '/' });
      }
      const personal = saved?.personal || {};
      const ranked = signedIn && saved?.global_rank != null;
      if (personal.best_all) toast.success('Best all time.');
      else if (personal.best_week) toast.success('Best this week.');
      else if (!ranked) toast.success('Saved');
      loadToday().catch(() => {});
      setPaste('');
      setCaption('');
      setCaptionOpen(false);
      previewRef.current = null;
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
    } catch (err) {
      setError(err.message || 'Could not post');
    } finally {
      setPending(false);
    }
  };

  actionRef.current = () => {
    if (pending) return;
    post();
  };

  useEffect(() => {
    const leave = () => {
      if (abandonRef.current || filedRef.current || !pasteRef.current.trim()) return;
      abandonRef.current = true;
      sendBeacon({
        event: 'element_click',
        element: 'Paste Abandoned',
        route: '/',
        game_slug: previewRef.current?.game?.slug || undefined,
      });
    };
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, []);

  useEffect(() => {
    try {
      if (paste) sessionStorage.setItem(PASTE_KEY, paste);
      else sessionStorage.removeItem(PASTE_KEY);
    } catch {
      /* private mode */
    }
  }, [paste]);

  useEffect(() => {
    let cancelled = false;
    loadToday().catch(() => {
      if (!cancelled) setToday({ on: '', scores: [] });
    });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Enter' || (!event.metaKey && !event.ctrlKey)) return;
      event.preventDefault();
      actionRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
  const canCopy = scores.length > 0 && !pending;
  const canPost = hasPaste && !pending;

  const openCopy = () => {
    if (pending) return;
    if (!scores.length) {
      toast.error('Nothing filed today.');
      return;
    }
    setCopyOpen(true);
  };

  const openCaption = () => {
    if (pending) return;
    setCaptionOpen(true);
    captionRef.current?.focus();
  };

  useEffect(() => {
    if (captionOpen) captionRef.current?.focus();
  }, [captionOpen]);

  return (
    <section data-testid="desk-home" className="w-full animate-fade-up border-b-2 border-primary pb-space-lg lg:max-w-measure lg:border lg:border-border-strong lg:bg-inset lg:p-space-lg">
      <div className="flex items-center justify-between gap-space-sm">
        <h1 className="min-w-0 font-masthead text-headline-xl-mobile text-primary text-balance md:text-headline-xl">
          What did you play today?
        </h1>
        <MastheadSlot />
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          post();
        }}
      >
        <div className="mt-space-md border border-border-strong bg-background focus-within:border-primary">
          <textarea
            id="result-paste"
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
            rows={3}
            placeholder="copy and paste your score from any daily game here."
            className="w-full resize-none bg-inset px-space-sm pt-space-sm font-mono text-base text-primary outline-none lg:bg-background"
          />
          {hasPaste && captionOpen ? (
            <div className="border-t border-border bg-background px-space-sm py-space-sm">
              <label htmlFor="score-caption" className={labelClass}>Caption</label>
              <CaptionField
                ref={captionRef}
                id="score-caption"
                value={caption}
                onChange={setCaption}
              />
            </div>
          ) : null}
          <div className="grid grid-cols-3 gap-space-sm border-t border-border bg-background px-space-sm py-space-sm">
            <GameMenu
              games={games}
              filedSlugs={filedSlugs}
              onOpen={onOpenGame || (() => {})}
              buttonClassName={secondaryButtonClass}
            />
            {hasPaste ? (
              <button
                type="button"
                data-track="Add caption"
                onClick={openCaption}
                className={`${pending ? quietButtonClass : secondaryButtonClass} min-w-0 whitespace-normal text-center`}
              >
                <span className="min-w-0">Add caption</span>
              </button>
            ) : (
              <button
                type="button"
                data-track="Copy"
                onClick={openCopy}
                className={`${canCopy ? secondaryButtonClass : quietButtonClass} min-w-0`}
              >
                Copy
                <CopyMark className="h-4 w-4" />
              </button>
            )}
            <button
              type="submit"
              data-track="Post"
              onClick={(event) => {
                if (canPost || pending) return;
                event.preventDefault();
                toast.error('Paste a result.');
              }}
              className={`${canPost ? primaryButtonClass : quietButtonClass} min-w-0`}
            >
              Post
              <CheckMark className="h-4 w-4" />
            </button>
          </div>
        </div>
        <PasteError message={error} signedIn={signedIn} onReport={report} />
      </form>
      {copyOpen ? (
        <CopyModal on={today?.on || ''} scores={scores} onClose={() => setCopyOpen(false)} />
      ) : null}
    </section>
  );
};

export default PasteDesk;
