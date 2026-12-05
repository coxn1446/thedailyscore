import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const TIP_WIDTH = 256;
const MARGIN = 8;

const placeTip = (button, tip) => {
  if (!button || !tip) return;
  const rect = button.getBoundingClientRect();
  const tipRect = tip.getBoundingClientRect();
  const width = tipRect.width || TIP_WIDTH;
  const height = tipRect.height || 64;
  const spaceBelow = window.innerHeight - rect.bottom - MARGIN;
  const spaceAbove = rect.top - MARGIN;
  const openBelow = spaceBelow >= height || spaceBelow >= spaceAbove;
  let top = openBelow ? rect.bottom + MARGIN : rect.top - height - MARGIN;
  top = Math.min(Math.max(MARGIN, top), window.innerHeight - height - MARGIN);
  const openRight = rect.left + width + MARGIN <= window.innerWidth;
  let left = openRight ? rect.left : rect.right - width;
  left = Math.min(Math.max(MARGIN, left), window.innerWidth - width - MARGIN);
  tip.style.top = `${top}px`;
  tip.style.left = `${left}px`;
};

const WeightTip = ({ text, label = 'How this average is calculated' }) => {
  const [open, setOpen] = useState(false);
  const fromMouse = useRef(false);
  const buttonRef = useRef(null);
  const tipRef = useRef(null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const sync = () => placeTip(buttonRef.current, tipRef.current);
    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('scroll', sync, true);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('scroll', sync, true);
    };
  }, [open, text]);

  return (
    <span
      className="relative inline-flex"
      onPointerEnter={(event) => {
        if (event.pointerType !== 'mouse') return;
        fromMouse.current = true;
        setOpen(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'mouse') return;
        fromMouse.current = false;
        setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => {
          if (fromMouse.current) return;
          setOpen((value) => !value);
        }}
        onBlur={() => setOpen(false)}
        className="inline-flex h-4 w-4 items-center justify-center border border-border font-sans text-caption normal-case tracking-normal text-muted hover:border-primary hover:text-primary"
      >
        ?
      </button>
      {open
        ? createPortal(
          <span
            ref={tipRef}
            role="tooltip"
            className="fixed z-40 w-64 border border-primary bg-background p-space-sm text-left font-sans text-caption normal-case tracking-normal text-primary"
          >
            {text}
          </span>,
          document.body
        )
        : null}
    </span>
  );
};

export default WeightTip;
