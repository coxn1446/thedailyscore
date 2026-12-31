import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import toast from 'react-hot-toast';
import {
  checkboxClass,
  dialogBodyClass,
  dialogCloseClass,
  dialogHeaderClass,
  dialogListClass,
  dialogOverlayClass,
  dialogShellClass,
  dialogTitleClass,
  inkButtonClass,
  ruleButtonClass,
} from '../Auth/AuthPageLayout';
import { CloseMark, CopyMark } from '../Brand/Marks';
import GameLogo from '../Brand/GameLogo';
import instagramLogo from '../../assets/instagram.png';
import StoryShare from '../Share/StoryShare';
import { formatResult, formatTodayCopy } from '../../helpers/scoreHelpers';
import { sendBeacon } from '../../helpers/beacon';
import { copyText } from '../../utils/copyText';
import { formatPuzzleDay } from '../../utils/relativeTime';

const iosApp = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
const WIDE_QUERY = '(min-width: 64rem)';

const useWide = () => {
  const [wide, setWide] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia(WIDE_QUERY).matches
  ));

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const media = window.matchMedia(WIDE_QUERY);
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  return wide;
};

const CopyModal = ({ on = '', scores = [], onClose }) => {
  const wide = useWide();
  const [picked, setPicked] = useState(() => new Set(scores.map((_, index) => index)));
  const [shareOpen, setShareOpen] = useState(false);
  const chosen = scores.filter((_, index) => picked.has(index));
  const preview = chosen.length ? formatTodayCopy({ on, scores: chosen }) : '';
  const allPicked = scores.length > 0 && picked.size === scores.length;
  const dateLabel = formatPuzzleDay(on);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggle = (index) => {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const selectAll = () => {
    setPicked(allPicked ? new Set() : new Set(scores.map((_, index) => index)));
  };

  const copyChosen = async () => {
    if (!chosen.length) return;
    try {
      await copyText(formatTodayCopy({ on, scores: chosen }));
      chosen.forEach((row) => {
        sendBeacon({
          event: 'element_click',
          element: 'Copy score',
          game_slug: row.slug || undefined,
          score_id: row.score_id || undefined,
        });
      });
      toast.success('Copied');
      onClose();
    } catch (err) {
      toast.error(err.message || 'Could not copy');
    }
  };

  const list = (
    <>
      <div className="flex items-center justify-between gap-space-md">
        <p className="font-sans text-kicker uppercase tracking-kicker text-muted">Select filed games</p>
        <button
          type="button"
          data-track="Copy · Select all"
          onClick={selectAll}
          className="font-sans text-caption text-muted underline decoration-primary underline-offset-2 hover:text-secondary"
        >
          Select all
        </button>
      </div>
      <ul className={`${dialogListClass} mt-space-sm`}>
        {scores.map((row, index) => {
          const id = `copy-score-${index}`;
          const mark = formatResult(row);
          return (
            <li key={`${row.slug || 'game'}-${index}`}>
              <label htmlFor={id} className="flex items-center gap-space-sm px-space-sm py-space-sm hover:bg-inset">
                <input
                  id={id}
                  type="checkbox"
                  className={checkboxClass}
                  checked={picked.has(index)}
                  onChange={() => toggle(index)}
                />
                <GameLogo slug={row.slug} />
                <span className="min-w-0 flex-1 font-sans text-body-md text-primary">{row.name}</span>
                {mark ? <span className="font-mono text-tabular-data text-primary">{mark}</span> : null}
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-space-lg border border-border bg-inset p-space-md">
        <p className="font-sans text-kicker uppercase tracking-kicker text-muted">Clipboard preview</p>
        <pre className="mt-space-xs whitespace-pre-wrap font-mono text-caption text-primary">{preview}</pre>
      </div>
    </>
  );

  const actions = (
    <div className={`mt-space-lg ${wide ? 'flex items-center justify-between gap-space-md' : 'grid grid-cols-2 gap-space-sm'}`}>
      {!iosApp() ? (
        <p className={`font-sans text-caption text-muted ${wide ? '' : 'col-span-2'}`}>
          Instagram Story cards are available on the iOS app.
        </p>
      ) : null}
      {wide ? (
        <div className="ml-auto flex items-center gap-space-sm">
          <button type="button" data-track="Copy · Cancel" onClick={onClose} className={ruleButtonClass}>
            Cancel
          </button>
          <button
            type="button"
            data-track="Copy today's scores"
            disabled={!chosen.length}
            onClick={copyChosen}
            className={`${inkButtonClass} ${chosen.length ? '' : 'bg-module text-muted hover:bg-module'}`}
          >
            Copy
            <CopyMark className="ml-space-xs h-4 w-4" />
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            data-track="Copy today's scores"
            disabled={!chosen.length}
            onClick={copyChosen}
            className={`${inkButtonClass} w-full ${chosen.length ? '' : 'bg-module text-muted hover:bg-module'}`}
          >
            Copy
            <CopyMark className="ml-space-xs h-4 w-4" />
          </button>
          {iosApp() && !shareOpen ? (
            <button
              type="button"
              data-track="Share to Instagram"
              onClick={() => setShareOpen(true)}
              className={`${ruleButtonClass} w-full`}
            >
              <img src={instagramLogo} alt="" className="mr-space-xs h-4 w-4 object-contain" />
              Share to Instagram
            </button>
          ) : (
            <button type="button" data-track="Copy · Cancel" onClick={onClose} className={`${ruleButtonClass} w-full`}>
              Cancel
            </button>
          )}
        </>
      )}
    </div>
  );

  const iosShare = iosApp() && wide && !shareOpen ? (
    <button
      type="button"
      data-track="Share to Instagram"
      onClick={() => setShareOpen(true)}
      className={`${ruleButtonClass} mt-space-sm w-full`}
    >
      <img src={instagramLogo} alt="" className="mr-space-xs h-4 w-4 object-contain" />
      Share to Instagram
    </button>
  ) : null;

  const story = iosApp() && shareOpen ? (
    <div className="mt-space-lg">
      <StoryShare embedded onClose={onClose} />
    </div>
  ) : null;

  const dialog = wide ? (
    <div className={dialogOverlayClass} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Copy Today’s Scores"
        className={`${dialogShellClass} max-w-xl`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={dialogHeaderClass}>
          <div>
            {dateLabel ? (
              <p className="font-sans text-kicker uppercase tracking-kicker text-secondary">{dateLabel}</p>
            ) : null}
            <h2 className={dialogTitleClass}>Copy Today’s Scores</h2>
          </div>
          <button type="button" aria-label="Close" data-track="Copy · Close" onClick={onClose} className={dialogCloseClass}>
            <CloseMark />
          </button>
        </div>
        <div className={dialogBodyClass}>
          {list}
          {actions}
          {iosShare}
          {story}
        </div>
      </div>
    </div>
  ) : (
    <div className="fixed inset-0 z-50 flex flex-col bg-background pt-safe-top pb-safe-bottom">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Copy Today’s Scores"
        className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-background"
      >
        <div className="flex shrink-0 items-center justify-between gap-space-sm border-b-2 border-primary px-margin py-space-sm">
          <button
            type="button"
            data-track="Back"
            onClick={onClose}
            className="font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary"
          >
            ← Back
          </button>
          <h2 className="font-masthead text-headline-md text-primary">Copy Today’s Scores</h2>
          <span className="w-12" aria-hidden="true" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-margin py-space-lg">
          {list}
          {actions}
          {story}
        </div>
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
};

export default CopyModal;
