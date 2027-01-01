import React, { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  dialogCloseClass,
  dialogHeaderClass,
  dialogOverlayClass,
  dialogShellClass,
  dialogTitleClass,
  inkButtonClass,
} from '../Auth/AuthPageLayout';
import { CloseMark, GripMark } from '../Brand/Marks';
import GameLogo from '../Brand/GameLogo';
import { gamesByGenre } from '../../helpers/gameCatalog';
import { guestGameList, saveGuestGames } from '../../helpers/guestCache';
import { sendBeacon } from '../../helpers/beacon';
import { fetchMyGames, saveMyGames } from '../../helpers/profileHelpers';
import { fetchBoardGlance } from '../../helpers/boardHelpers';
import { selectIsAuthenticated, selectUser } from '../../store/auth.reducer';
import { visitRead, visitWrite } from '../../utils/visitCache';

export const reorderGames = (games, fromSlug, toSlug) => {
  const from = games.findIndex((game) => game.slug === fromSlug);
  const to = games.findIndex((game) => game.slug === toSlug);
  if (from < 0 || to < 0 || from === to) return games;
  const next = [...games];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

const groupedOrder = (games, popularity) => gamesByGenre(games, popularity).flatMap((genre) => genre.games);

const GamePicker = ({ onClose, onSaved }) => {
  const signedIn = useSelector(selectIsAuthenticated);
  const user = useSelector(selectUser);
  const cachedGames = visitRead(user?.user_id, 'games');
  const cachedGlance = visitRead(user?.user_id, 'glance');
  const [games, setGames] = useState(() => cachedGames?.games || []);
  const [popularity, setPopularity] = useState(() => cachedGlance?.popularity || cachedGlance?.rows || []);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState('');
  const [ghost, setGhost] = useState(null);
  const gamesRef = useRef([]);
  const saveSeq = useRef(0);
  const dragRef = useRef(null);
  const listRef = useRef(null);
  const ghostRef = useRef(null);
  gamesRef.current = games;

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    fetchBoardGlance()
      .then((data) => {
        if (data) visitWrite(user?.user_id, 'glance', '', data);
        if (!cancelled) setPopularity(data?.popularity || data?.rows || []);
      })
      .catch(() => {});
    if (!signedIn) {
      setGames(guestGameList());
      return () => {
        cancelled = true;
      };
    }
    fetchMyGames()
      .then((data) => {
        visitWrite(user.user_id, 'games', '', data);
        if (!cancelled) setGames(data.games || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load games.');
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn, user?.user_id]);

  const publish = (next) => {
    setGames(next);
    gamesRef.current = next;
    window.dispatchEvent(new CustomEvent('ds:games', { detail: { games: next } }));
  };

  const persist = async (next, previous = games) => {
    if (!next.some((game) => game.enabled)) {
      setError('Select a game');
      return;
    }
    setError('');
    const ordered = groupedOrder(next, popularity);
    publish(ordered);
    const seq = saveSeq.current + 1;
    saveSeq.current = seq;
    const payload = ordered.map((game) => ({ slug: game.slug, enabled: game.enabled }));
    try {
      const saved = signedIn ? await saveMyGames(payload) : saveGuestGames(payload);
      if (saveSeq.current !== seq) return;
      publish(saved.games || ordered);
      onSaved?.();
      sendBeacon({ event: 'element_click', element: 'Games Saved' });
    } catch (err) {
      if (saveSeq.current !== seq) return;
      publish(previous);
      const message = err.message || 'Could not save games.';
      setError(message);
      toast.error(message);
    }
  };

  const toggle = (slug) => {
    const next = games.map((game) => (game.slug === slug ? { ...game, enabled: !game.enabled } : game));
    persist(next);
  };

  const placeDrag = (clientY) => {
    const drag = dragRef.current;
    const list = listRef.current;
    if (!drag || !list) return;
    const target = [...list.querySelectorAll('li[data-slug]')].find((item) => {
      const box = item.getBoundingClientRect();
      return clientY >= box.top && clientY < box.bottom;
    });
    if (!target || target.dataset.slug === drag.slug) return;
    if (target.dataset.genre !== drag.genre) return;
    const next = reorderGames(gamesRef.current, drag.slug, target.dataset.slug);
    if (next === gamesRef.current) return;
    gamesRef.current = next;
    drag.moved = true;
    setGames(next);
  };

  const placeGhost = (x, y) => {
    const node = ghostRef.current;
    if (!node || x == null || y == null) return;
    node.style.transform = `translate(${x + 12}px, ${y + 12}px)`;
  };

  useEffect(() => {
    if (!ghost || !dragRef.current) return;
    placeGhost(dragRef.current.x, dragRef.current.y);
  }, [ghost]);

  const endDrag = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging('');
    setGhost(null);
    if (drag?.moved) persist(gamesRef.current, drag.origin);
  };

  const startDrag = (event, slug, genre) => {
    if (dragRef.current) return;
    event.preventDefault();
    const game = gamesRef.current.find((item) => item.slug === slug);
    dragRef.current = {
      slug,
      genre,
      moved: false,
      origin: gamesRef.current,
      x: event.clientX,
      y: event.clientY,
    };
    setDragging(slug);
    setGhost(game ? { slug: game.slug, name: game.name } : null);
    const move = (pointer) => {
      const point = pointer.clientY;
      if (dragRef.current) {
        dragRef.current.x = pointer.clientX;
        dragRef.current.y = pointer.clientY;
      }
      placeGhost(pointer.clientX, pointer.clientY);
      if (point == null) return;
      placeDrag(point);
    };
    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      endDrag();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  return (
    <div className={`${dialogOverlayClass} pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]`} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="select-games-title"
        className={`${dialogShellClass} max-w-md`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={dialogHeaderClass}>
          <h2 id="select-games-title" className={dialogTitleClass}>Select Your Games</h2>
          <button type="button" aria-label="Close" data-track="Select Your Games · Close" onClick={onClose} className={dialogCloseClass}>
            <CloseMark />
          </button>
        </div>
        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-space-lg py-space-lg">
          {gamesByGenre(games, popularity).map((genre) => (
            <div key={genre.id} className="mt-space-lg first:mt-0 border border-border">
              <p className="border-b border-border bg-inset px-space-sm py-space-xs font-sans text-kicker uppercase tracking-kicker text-muted">{genre.name}</p>
              <ul className="divide-y divide-border">
                {genre.games.map((game) => (
                  <li
                    key={game.slug}
                    data-slug={game.slug}
                    data-genre={genre.id}
                    className={`flex items-center gap-space-md px-space-sm py-space-sm ${dragging === game.slug ? 'bg-inset' : ''}`}
                  >
                    <button
                      type="button"
                      aria-label={`Reorder ${game.name}`}
                      data-track={`Reorder ${game.name}`}
                      onPointerDown={(event) => startDrag(event, game.slug, genre.id)}
                      className="cursor-grab touch-none text-muted hover:text-primary active:cursor-grabbing"
                    >
                      <GripMark />
                    </button>
                    <span className="flex min-w-0 flex-1 items-center gap-space-sm font-sans text-body-md text-primary">
                      <GameLogo slug={game.slug} />
                      {game.name}
                    </span>
                    <button
                      type="button"
                      aria-pressed={game.enabled}
                      data-track={`Game · ${game.name}`}
                      data-track-game={game.slug}
                      onClick={() => toggle(game.slug)}
                      className="relative h-6 w-10 shrink-0 overflow-hidden border border-primary bg-background"
                    >
                      <span className={`absolute inset-y-0 left-0 w-5 ${game.enabled ? 'translate-x-full bg-secondary' : 'bg-primary'}`} />
                      <span className="sr-only">{game.enabled ? 'On' : 'Off'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {error ? (
          <p role="alert" className="mt-space-sm px-space-lg font-sans text-body-md text-error">{error}</p>
        ) : null}
        <div className="shrink-0 p-space-lg">
          <button type="button" data-track="Select Your Games · Done" onClick={onClose} className={inkButtonClass}>
            Done
          </button>
        </div>
      </div>
      {ghost ? (
        <div
          ref={ghostRef}
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-0 z-50 flex items-center gap-space-sm border border-primary bg-background px-space-sm py-space-xs"
        >
          <GameLogo slug={ghost.slug} />
          <span className="font-sans text-body-md text-primary">{ghost.name}</span>
        </div>
      ) : null}
    </div>
  );
};

export default GamePicker;
