import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import PublishForm from './PublishForm';
import CopyModal from './CopyModal';
import GameLogo from '../Brand/GameLogo';
import { CheckMark, CopyMark } from '../Brand/Marks';
import GameMenu from './GameMenu';
import { sendBeacon } from '../../helpers/beacon';
import { fileGuestScore, guestTodayPayload } from '../../helpers/guestCache';
import { clientTimezone } from '../../helpers/identity';
import { notifyLoginRequired } from '../../helpers/loginRequired';
import { SCORE_POSTED, fetchTodayScores, formatResult, postScore, previewScore } from '../../helpers/scoreHelpers';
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

const ResultBlock = ({ result }) => (
  <div>
    <p className="flex items-center gap-space-sm font-sans text-kicker uppercase tracking-kicker text-secondary">
      <GameLogo slug={result.game?.slug} />
      {result.game.name}
    </p>
    <p className="mt-space-xs font-mono text-caption text-muted">#{result.puzzle_number}</p>
    <p className="mt-space-sm font-mono text-headline-md text-primary">{formatResult(result)}</p>
    {result.snippet ? (
      <pre className="mt-space-md overflow-x-auto whitespace-pre-wrap border border-border bg-inset p-space-sm font-mono text-caption text-primary">
        {result.snippet}
      </pre>
    ) : null}
  </div>
);

const PasteError = ({ message, signedIn, onReport }) => {
  if (!message) return null;
  if (message === 'Unrecognized result') {
    return (
      <p role="alert" className="mt-space-sm font-sans text-body-md text-error">
        Game not recognized.{' '}
        {signedIn ? (
          <Link to="/request-game" className={linkClass}>
            Submit a request for a new game?
          </Link>
        ) : (
          <button type="button" onClick={() => notifyLoginRequired('game_request')} className={linkClass}>
            Submit a request for a new game?
          </button>
        )}
        {' '}
        <button type="button" onClick={signedIn ? onReport : () => notifyLoginRequired('bug_report')} className={linkClass}>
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

const rowButtonClass = (ready) =>
  `inline-flex w-full items-center justify-center gap-space-xs px-space-sm py-space-sm font-sans text-caption font-bold uppercase tracking-kicker ${
    ready ? 'bg-primary text-on-primary hover:bg-secondary' : 'bg-module text-muted'
  }`;

const PasteDesk = ({ onPosted, games = [], onOpenGame }) => {
  const signedIn = useSelector(selectIsAuthenticated);
  const [phase, setPhase] = useState('empty');
  const [paste, setPaste] = useState(savedPaste);
  const [preview, setPreview] = useState(null);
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
  const previewRef = useRef(preview);
  pasteRef.current = paste;
  previewRef.current = preview;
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

  const submit = async () => {
    if (pending || !paste.trim()) return;
    setPending(true);
    setError('');
    try {
      const data = await previewScore(paste, clientTimezone());
      setPreview(data);
      setPhase('preview');
    } catch (err) {
      setPreview(null);
      setPhase('empty');
      setError(err.message || 'Unrecognized result');
    } finally {
      setPending(false);
    }
  };

  const confirm = async () => {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const note = caption.trim();
      const saved = signedIn
        ? await postScore(paste, [], undefined, note)
        : fileGuestScore(paste, preview, new Date(), note);
      filedRef.current = true;
      const filed = Array.isArray(saved?.results) && saved.results.length ? saved.results : [saved];
      if (signedIn && !saved?.updated) {
        const scoreId = Number(saved?.score_id);
        const slug = saved?.game?.slug || preview?.game?.slug || '';
        if (scoreId) sendBeacon({ event: 'score_posted', score_id: scoreId, game_slug: slug || undefined, route: '/' });
      } else if (!signedIn && !saved?.updated) {
        const slug = preview?.game?.slug || saved?.game?.slug || '';
        sendBeacon({ event: 'guest_score_filed', game_slug: slug || undefined, route: '/' });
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
      setPreview(null);
      setPhase('empty');
      if (signedIn && saved?.global_rank != null) toast.success(`Rank ${saved.global_rank}`);
      const unlocked = Array.isArray(saved?.trophies_awarded) ? saved.trophies_awarded : [];
      unlocked.forEach((trophy) => {
        if (trophy?.title) toast.success(`Trophy: ${trophy.title}.`);
      });
      filed.forEach((row) => {
        const slug = row?.slug || row?.game?.slug || preview?.game?.slug || '';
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
    if (phase === 'preview') confirm();
    else submit();
  };

  useEffect(() => {
    const leave = () => {
      if (abandonRef.current || filedRef.current || !pasteRef.current.trim()) return;
      abandonRef.current = true;
      sendBeacon({
        event: 'paste_abandoned',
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

  const edit = () => {
    setPhase('empty');
    setError('');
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

  const canCopy = scores.length > 0 && !pending;
  const canSubmit = paste.trim().length > 0 && !pending;

  const openCopy = () => {
    if (pending) return;
    if (!scores.length) {
      toast.error('Nothing filed today.');
      return;
    }
    setCopyOpen(true);
  };

  return (
    <section data-testid="desk-home" className="w-full animate-fade-up lg:max-w-measure">
      <h1 className="font-masthead text-headline-xl-mobile text-primary text-balance md:text-headline-lg">
        What did you play today?
      </h1>
      {phase === 'empty' ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="mt-space-md border border-border-strong bg-background focus-within:border-primary">
            <textarea
              id="result-paste"
              aria-label="Result"
              value={paste}
              onChange={(event) => {
                setPaste(event.target.value);
                if (error) setError('');
              }}
              spellCheck={false}
              autoCapitalize="off"
              rows={3}
              placeholder="copy and paste your score from any daily game here."
              className="w-full resize-none bg-background px-space-sm pt-space-sm font-mono text-base text-primary outline-none"
            />
            <div className="flex items-center gap-space-sm border-t border-border px-space-sm py-space-sm">
              <GameMenu
                games={games}
                filedSlugs={filedSlugs}
                onOpen={onOpenGame || (() => {})}
                buttonClassName={rowButtonClass(true)}
              />
              <button
                type="button"
                onClick={openCopy}
                className={`${rowButtonClass(canCopy)} min-w-0 flex-1`}
              >
                Copy
                <CopyMark className="h-4 w-4" />
              </button>
              <button
                type="submit"
                onClick={(event) => {
                  if (canSubmit || pending) return;
                  event.preventDefault();
                  toast.error('Paste a result.');
                }}
                className={`${rowButtonClass(canSubmit)} min-w-0 flex-1`}
              >
                Submit
                <CheckMark className="h-4 w-4" />
              </button>
            </div>
          </div>
          <PasteError message={error} signedIn={signedIn} onReport={report} />
        </form>
      ) : null}

      {phase === 'preview' && preview ? (
        <form
          className="mt-space-md"
          onSubmit={(event) => {
            event.preventDefault();
            confirm();
          }}
        >
          <div className="border border-border-strong bg-background">
            <div className="space-y-space-md px-space-sm pt-space-sm">
              {(Array.isArray(preview.results) && preview.results.length
                ? preview.results
                : [preview]
              ).map((result) => (
                <ResultBlock
                  key={`${result.game?.slug || result.slug}-${result.puzzle_number}`}
                  result={result}
                />
              ))}
            </div>
            <PublishForm
              pending={pending}
              error={error}
              onEdit={edit}
              caption={caption}
              onCaption={setCaption}
              captionOpen={captionOpen}
              onAddCaption={() => setCaptionOpen(true)}
            />
          </div>
        </form>
      ) : null}
      {copyOpen ? (
        <CopyModal on={today?.on || ''} scores={scores} onClose={() => setCopyOpen(false)} />
      ) : null}
    </section>
  );
};

export default PasteDesk;
