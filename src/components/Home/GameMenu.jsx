import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import GameLogo from '../Brand/GameLogo';
import { CheckMark, PlusMark } from '../Brand/Marks';
import { gamesByGenre } from '../../helpers/gameCatalog';
import { fetchBoardGlance } from '../../helpers/boardHelpers';
import { visitRead, visitWrite } from '../../utils/visitCache';
import { useSelector } from 'react-redux';
import { selectUser } from '../../store/auth.reducer';

const CLOSE_OVERLAYS = 'ds:close-overlays';

const linkClass =
  'flex items-center justify-between gap-space-sm border border-border bg-background px-space-sm py-space-sm font-sans text-body-md text-primary hover:border-primary hover:text-secondary';

const GameMenu = ({ games, filedSlugs = [], onOpen, buttonClassName }) => {
  const user = useSelector(selectUser);
  const [open, setOpen] = useState(false);
  const cachedGlance = visitRead(user?.user_id, 'glance');
  const [popularity, setPopularity] = useState(() => cachedGlance?.popularity || cachedGlance?.rows || []);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const filed = new Set(filedSlugs);

  useEffect(() => {
    let cancelled = false;
    fetchBoardGlance()
      .then((data) => {
        if (data) visitWrite(user?.user_id, 'glance', '', data);
        if (!cancelled) setPopularity(data?.popularity || data?.rows || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.user_id]);

  useEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const button = buttonRef.current;
      const menu = menuRef.current;
      if (!button || !menu) return;
      const rect = button.getBoundingClientRect();
      const gutter = 8;
      const tab = document.querySelector('[data-testid="mobile-tab-bar"]');
      const tabBox = tab?.getBoundingClientRect();
      const viewport = window.visualViewport;
      const viewportBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const floor = tabBox && tabBox.height > 0 ? Math.min(viewportBottom, tabBox.top) : viewportBottom;
      const roomBelow = Math.max(0, floor - rect.bottom - gutter * 2);
      const roomAbove = Math.max(0, rect.top - gutter);
      const openUp = roomBelow < 240 && roomAbove > roomBelow;
      const maxHeight = openUp ? roomAbove : roomBelow;
      menu.style.maxHeight = `${maxHeight}px`;
      const list = menu.querySelector('[data-game-list]');
      if (list) list.style.maxHeight = `${maxHeight}px`;
      menu.style.left = `${rect.left}px`;
      if (openUp) {
        menu.style.top = 'auto';
        menu.style.bottom = `${window.innerHeight - rect.top + gutter}px`;
      } else {
        menu.style.bottom = 'auto';
        menu.style.top = `${rect.bottom + gutter}px`;
      }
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
    <div className="min-w-0 flex-1">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        data-track="Play"
        onClick={() => setOpen((value) => !value)}
        className={buttonClassName}
      >
        Play
        <PlusMark className="h-4 w-4" />
      </button>
      {open ? createPortal(
        <nav
          ref={menuRef}
          aria-label="Games"
          className="fixed z-40 flex min-h-0 w-max max-w-full flex-col overflow-hidden border border-border-strong bg-inset"
        >
          <div data-game-list className="flex min-h-0 flex-col gap-space-md overflow-y-auto overscroll-contain p-space-md">
          {gamesByGenre(games, popularity).map((genre) => (
            <div key={genre.id} className="flex flex-col gap-space-sm">
              <p className="font-sans text-kicker uppercase tracking-kicker text-muted">{genre.name}</p>
              {genre.games.map((game) => (
                <a
                  key={game.slug}
                  href={game.href}
                  data-game={game.slug}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => {
                    setOpen(false);
                    onOpen(event);
                  }}
                  className={linkClass}
                >
                  <span className="flex min-w-0 items-center gap-space-sm">
                    <GameLogo slug={game.slug} />
                    {game.name}
                  </span>
                  {filed.has(game.slug) ? (
                    <span aria-label="Filed today" className="text-secondary">
                      <CheckMark />
                    </span>
                  ) : null}
                </a>
              ))}
            </div>
          ))}
          </div>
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
