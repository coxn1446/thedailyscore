import React, { useEffect, useRef } from 'react';
import { fieldClass, inkButtonClass, labelClass, ruleButtonClass } from '../Auth/AuthPageLayout';

const PublishForm = ({
  onEdit,
  pending,
  error,
  caption,
  onCaption,
  captionOpen,
  onAddCaption,
}) => {
  const fieldRef = useRef(null);

  useEffect(() => {
    if (captionOpen) fieldRef.current?.focus();
  }, [captionOpen]);

  const addCaption = () => {
    if (captionOpen) fieldRef.current?.focus();
    onAddCaption();
  };

  return (
    <>
      {error ? (
        <p role="alert" className="px-space-sm pt-space-sm font-sans text-body-md text-error">
          {error}
        </p>
      ) : null}
      {captionOpen ? (
        <div className="px-space-sm pt-space-sm">
          <label htmlFor="preview-caption" className={labelClass}>Caption</label>
          <textarea
            ref={fieldRef}
            id="preview-caption"
            value={caption}
            onChange={(event) => onCaption(event.target.value)}
            maxLength={280}
            rows={2}
            className={`${fieldClass} font-sans`}
          />
        </div>
      ) : null}
      <div className="mt-space-sm flex flex-wrap items-center gap-space-sm border-t border-border px-space-sm py-space-sm">
        <button type="button" disabled={pending} onClick={onEdit} className={ruleButtonClass}>
          Edit
        </button>
        <div className="ml-auto flex items-center gap-space-sm">
          <button type="button" disabled={pending} onClick={addCaption} className={ruleButtonClass}>
            Add caption
          </button>
          <button type="submit" disabled={pending} className={inkButtonClass}>
            Post
          </button>
        </div>
      </div>
    </>
  );
};

export default PublishForm;
