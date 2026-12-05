import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TrophySeal, TROPHY_SEAL_DESCRIPTIONS, TROPHY_SEAL_TITLES } from './TrophySeals';

const MARGIN = 8;
const TIP_WIDTH = 176;

const placeTip = (anchor, tip) => {
  if (!anchor || !tip) return;
  const rect = anchor.getBoundingClientRect();
  const tipRect = tip.getBoundingClientRect();
  const width = tipRect.width || TIP_WIDTH;
  const height = tipRect.height || 72;
  const spaceAbove = rect.top - MARGIN;
  const spaceBelow = window.innerHeight - rect.bottom - MARGIN;
  const openAbove = spaceAbove >= height || spaceAbove >= spaceBelow;
  let top = openAbove ? rect.top - height - MARGIN : rect.bottom + MARGIN;
  top = Math.min(Math.max(MARGIN, top), window.innerHeight - height - MARGIN);
  let left = rect.right - width;
  left = Math.min(Math.max(MARGIN, left), window.innerWidth - width - MARGIN);
  tip.style.top = `${top}px`;
  tip.style.left = `${left}px`;
};

const TrophyTip = ({
  trophyId,
  title,
  description,
  gameSlug = null,
  className = 'h-8 w-8',
  count = null,
}) => {
  const tipId = useId();
  const rootRef = useRef(null);
  const tipRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [hoverable, setHoverable] = useState(false);
  const label = title || TROPHY_SEAL_TITLES[trophyId] || trophyId;
  const detail = description || TROPHY_SEAL_DESCRIPTIONS[trophyId] || '';

  useEffect(() => {
    const media = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setHoverable(media.matches);
    sync();
    media.addEventListener?.('change', sync);
    return () => media.removeEventListener?.('change', sync);
  }, []);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const sync = () => placeTip(rootRef.current, tipRef.current);
    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('scroll', sync, true);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('scroll', sync, true);
    };
  }, [open, label, detail]);

  useEffect(() => {
    if (!open || hoverable) return undefined;
    const onPointer = (event) => {
      if (rootRef.current?.contains(event.target)) return;
      if (tipRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, hoverable]);

  return (
    <span ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? tipId : undefined}
        aria-expanded={open}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!hoverable) setOpen((value) => !value);
        }}
        onMouseEnter={hoverable ? () => setOpen(true) : undefined}
        onMouseLeave={hoverable ? () => setOpen(false) : undefined}
        onFocus={hoverable ? () => setOpen(true) : undefined}
        onBlur={hoverable ? () => setOpen(false) : undefined}
        className="inline-flex items-center gap-space-xs text-primary"
      >
        <TrophySeal trophyId={trophyId} className={className} title="" gameSlug={gameSlug} />
        {count != null && count > 1 ? (
          <span className="font-mono text-caption text-muted">{`×${count}`}</span>
        ) : null}
      </button>
      {open
        ? createPortal(
          <span
            ref={tipRef}
            id={tipId}
            role="tooltip"
            className="fixed z-40 w-44 border border-primary bg-background p-space-sm text-left"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="block font-sans text-kicker uppercase tracking-kicker text-primary">{label}</span>
            {detail ? (
              <span className="mt-space-xs block font-sans text-caption text-muted">{detail}</span>
            ) : null}
          </span>,
          document.body
        )
        : null}
    </span>
  );
};

export default TrophyTip;
