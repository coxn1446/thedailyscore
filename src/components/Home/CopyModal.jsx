import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import toast from 'react-hot-toast';
import { checkboxClass } from '../Auth/AuthPageLayout';
import { CloseMark, CopyMark } from '../Brand/Marks';
import GameLogo from '../Brand/GameLogo';
import instagramLogo from '../../assets/instagram.png';
import StoryShare from '../Share/StoryShare';
import { formatResult, formatTodayCopy } from '../../helpers/scoreHelpers';
import { sendBeacon } from '../../helpers/beacon';
import { copyText } from '../../utils/copyText';

const iosApp = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';

const rowButtonClass = (ready) =>
  `inline-flex items-center justify-center gap-space-xs px-space-sm py-space-sm font-sans text-caption font-bold uppercase tracking-kicker ${
    ready ? 'bg-primary text-on-primary hover:bg-secondary' : 'bg-module text-muted'
  }`;

const CopyModal = ({ on = '', scores = [], onClose }) => {
  const [picked, setPicked] = useState(() => new Set(scores.map((_, index) => index)));
  const [shareOpen, setShareOpen] = useState(false);
  const chosen = scores.filter((_, index) => picked.has(index));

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

  const dialog = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-inset px-margin py-space-lg" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Copy"
        className="flex max-h-[70dvh] w-full max-w-md flex-col overflow-hidden border border-primary bg-background p-space-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-space-md">
          <h2 className="font-masthead text-headline-md text-primary">Copy</h2>
          <button type="button" aria-label="Close" data-track="Copy · Close" onClick={onClose} className="text-primary">
            <CloseMark />
          </button>
        </div>
        <ul className="mt-space-lg min-h-0 space-y-space-sm overflow-y-auto">
          {scores.map((row, index) => {
            const id = `copy-score-${index}`;
            const mark = formatResult(row);
            return (
              <li key={`${row.slug || 'game'}-${index}`}>
                <label htmlFor={id} className="flex items-center gap-space-sm">
                  <input
                    id={id}
                    type="checkbox"
                    className={checkboxClass}
                    checked={picked.has(index)}
                    onChange={() => toggle(index)}
                  />
                  <GameLogo slug={row.slug} />
                  <span className="min-w-0 flex-1 font-sans text-body-md text-primary">{row.name}</span>
                  {mark ? <span className="font-mono text-body-md text-primary">{mark}</span> : null}
                </label>
              </li>
            );
          })}
        </ul>
        <button type="button" data-track="Copy today's scores" disabled={!chosen.length} onClick={copyChosen} className={`${rowButtonClass(chosen.length > 0)} mt-space-lg shrink-0`}>
          Copy
          <CopyMark className="h-4 w-4" />
        </button>
        {iosApp() && !shareOpen ? (
          <button
            type="button"
            data-track="Share to Instagram"
            onClick={() => setShareOpen(true)}
            className={`${rowButtonClass(true)} mt-space-sm shrink-0`}
          >
            <img src={instagramLogo} alt="" className="h-4 w-4 object-contain" />
            Share to Instagram
          </button>
        ) : null}
        {iosApp() && shareOpen ? (
          <div className="min-h-0 overflow-y-auto">
            <StoryShare embedded onClose={onClose} />
          </div>
        ) : null}
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
};

export default CopyModal;
