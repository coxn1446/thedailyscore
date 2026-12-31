import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CloseMark } from '../Brand/Marks';
import {
  dialogBodyClass,
  dialogCloseClass,
  dialogHeaderClass,
  dialogOverlayClass,
  dialogShellClass,
  dialogTitleClass,
  fieldClass,
  inkButtonClass,
} from '../Auth/AuthPageLayout';
import { fetchGifs, importGif } from '../../helpers/gifHelpers';

const GifPicker = ({ onClose, onPick }) => {
  const [query, setQuery] = useState('');
  const [gifs, setGifs] = useState([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      fetchGifs(query)
        .then((data) => {
          if (!cancelled) setGifs(Array.isArray(data?.gifs) ? data.gifs : []);
        })
        .catch((err) => {
          if (!cancelled) {
            setGifs([]);
            setError(err.message || 'Could not load GIFs.');
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, query ? 250 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const choose = async (gif) => {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const mediaUrl = await importGif(gif.url);
      if (!mediaUrl) throw new Error('Could not save GIF');
      onPick(mediaUrl);
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save GIF');
    } finally {
      setPending(false);
    }
  };

  const dialog = (
    <div className={dialogOverlayClass} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gif-picker-title"
        className={`${dialogShellClass} max-w-md`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={dialogHeaderClass}>
          <h2 id="gif-picker-title" className={dialogTitleClass}>GIF</h2>
          <button type="button" aria-label="Close" onClick={onClose} className={dialogCloseClass}>
            <CloseMark />
          </button>
        </div>
        <div className={dialogBodyClass}>
          <label htmlFor="gif-search" className="sr-only">Search GIFs</label>
          <input
            id="gif-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            className={fieldClass}
            autoComplete="off"
          />
          {error ? <p role="alert" className="mt-space-sm font-sans text-body-md text-error">{error}</p> : null}
          <div className="mt-space-md">
            {loading ? (
              <p className="font-mono text-caption uppercase tracking-kicker text-muted">Loading</p>
            ) : (
              <ul className="grid grid-cols-2 gap-space-sm">
                {gifs.map((gif) => (
                  <li key={gif.id || gif.url}>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => choose(gif)}
                      className="block w-full border border-border bg-inset p-space-xs hover:border-primary"
                      aria-label={gif.title || 'GIF'}
                    >
                      <img src={gif.preview_url || gif.url} alt="" className="h-28 w-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!loading && !gifs.length && !error ? (
              <p className="font-sans text-body-md text-muted">No GIFs.</p>
            ) : null}
          </div>
          <button type="button" onClick={onClose} className={`${inkButtonClass} mt-space-md`}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
};

export default GifPicker;
