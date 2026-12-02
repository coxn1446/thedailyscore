import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import GameLogo from '../Brand/GameLogo';
import { CheckMark, PlusMark } from '../Brand/Marks';

const CLOSE_OVERLAYS = 'ds:close-overlays';

const linkClass =
  'inline-flex items-center gap-space-sm whitespace-nowrap font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary';

const GameMenu = ({ games, filedSlugs = [], onOpen }) => {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const filed = new Set(filedSlugs);

  useEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const button = buttonRef.current;
      const menu = menuRef.current;
      if (!button || !menu) return;
      const rect = button.getBoundingClientRect();
      menu.style.top = `${rect.bottom + 8}px`;
      menu.style.left = `${rect.left}px`;
    };
    place();
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onPointer = (event) => {
      if (buttonRef.current?.contains(event.target)) return;
      if (menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onClose = () => setOpen(false);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener(CLOSE_OVERLAYS, onClose);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener(CLOSE_OVERLAYS, onClose);
    };
  }, [open]);

  return (
    <div>
      <button
        ref={buttonRef}
        type="button"
        aria-label="Games"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center border border-primary p-space-xs text-primary hover:bg-primary hover:text-on-primary"
      >
        <PlusMark />
      </button>
      {open ? createPortal(
        <nav
          ref={menuRef}
          aria-label="Games"
          className="fixed z-40 flex w-max flex-col gap-space-sm border border-primary bg-background p-space-md"
        >
          {games.map((game) => (
            <a
              key={game.slug}
              href={game.href}
              target="_blank"
              rel="noreferrer"
              onClick={(event) => {
                setOpen(false);
                onOpen(event);
              }}
              className={linkClass}
            >
              <GameLogo slug={game.slug} />
              {game.name}
              {filed.has(game.slug) ? (
                <span aria-label="Filed today" className="text-secondary">
                  <CheckMark />
                </span>
              ) : null}
            </a>
          ))}
        </nav>,
        document.body
      ) : null}
    </div>
  );
};

export const closeOverlays = () => {
  window.dispatchEvent(new Event(CLOSE_OVERLAYS));
};

export default GameMenu;
