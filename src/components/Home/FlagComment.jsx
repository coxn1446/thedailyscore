import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { CloseMark } from '../Brand/Marks';
import {
  dialogCloseClass,
  dialogHeaderClass,
  dialogOverlayClass,
  dialogShellClass,
  dialogTitleClass,
  fieldClass,
  inkButtonClass,
  ruleButtonClass,
} from '../Auth/AuthPageLayout';
import {
  COMMENT_REPORT_OTHER,
  COMMENT_REPORT_OTHER_MIN,
  COMMENT_REPORT_REASONS,
} from '../../constants/commentReportReasons';

const FlagComment = ({ sending = false, onClose, onSubmit }) => {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const other = reason === COMMENT_REPORT_OTHER;
  const noteOk = !other || details.trim().length >= COMMENT_REPORT_OTHER_MIN;

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape' && !sending) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, sending]);

  const dialog = (
    <div className={dialogOverlayClass} onClick={() => !sending && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="flag-comment-title"
        className={`${dialogShellClass} max-w-md`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={dialogHeaderClass}>
          <h2 id="flag-comment-title" className={dialogTitleClass}>Flag comment</h2>
          <button type="button" aria-label="Close" data-track="Flag comment · Close" disabled={sending} onClick={onClose} className={dialogCloseClass}>
            <CloseMark />
          </button>
        </div>
        <form
          className="flex min-h-0 flex-1 flex-col overflow-hidden p-space-lg"
          onSubmit={(event) => {
            event.preventDefault();
            if (sending || !reason) return;
            if (!noteOk) {
              toast.error('Add a short note');
              return;
            }
            onSubmit({ reason, details });
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden border border-border">
            <p id="flag-comment-reason" className="shrink-0 px-space-sm pt-space-sm font-sans text-body-md text-primary">Why are you flagging this comment?</p>
            <div role="radiogroup" aria-labelledby="flag-comment-reason" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-space-sm py-space-sm">
              {COMMENT_REPORT_REASONS.map((item) => (
                <label key={item.code} className="flex cursor-pointer items-start gap-space-sm px-space-xs py-space-sm hover:bg-inset">
                  <input
                    type="radio"
                    name="flag-comment-reason"
                    value={item.code}
                    checked={reason === item.code}
                    disabled={sending}
                    onChange={() => setReason(item.code)}
                    className="mt-1 shrink-0"
                  />
                  <span className="font-sans text-body-md text-primary">{item.label}</span>
                </label>
              ))}
            </div>
          </div>
          <label htmlFor="flag-comment-note" className="mt-space-md shrink-0 font-sans text-caption text-muted">
            {other ? 'Note' : 'Note, optional'}
          </label>
          <textarea
            id="flag-comment-note"
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            rows={3}
            disabled={sending}
            placeholder={other ? 'What happened?' : 'Add a detail'}
            className={`${fieldClass} mt-space-xs shrink-0 resize-none`}
          />
          <div className="mt-space-md flex shrink-0 justify-end gap-space-sm">
            <button type="button" disabled={sending} onClick={onClose} className={ruleButtonClass}>Cancel</button>
            <button type="submit" disabled={!reason || sending} className={inkButtonClass}>
              {sending ? 'Sending' : 'Submit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
};

export default FlagComment;
