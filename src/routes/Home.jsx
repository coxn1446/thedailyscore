import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import PasteDesk from '../components/Home/PasteDesk';
import BoardGlance from '../components/Home/BoardGlance';
import NewsDesk from '../components/Home/NewsDesk';
import StreakDesk from '../components/Home/StreakDesk';
import YouVsUsual from '../components/Home/YouVsUsual';
import JustPlayed from '../components/Home/JustPlayed';
import { GAME_LINKS } from '../helpers/gameCatalog';
import openGame from '../helpers/openGame';
import {
  guestHomeGames,
  guestImportUserId,
  markGuestImportTried,
} from '../helpers/guestCache';
import { importGuestIntoAccount } from '../helpers/guestImport';
import { saveFeedScope } from '../helpers/feedHelpers';
import { fetchNews } from '../helpers/newsHelpers';
import { notifyLoginRequired } from '../helpers/loginRequired';
import { fetchMyGames } from '../helpers/profileHelpers';
import { selectUser } from '../store/auth.reducer';
import { visitRead, visitWrite } from '../utils/visitCache';

const HOME_GAMES_KEY = 'ds:home-games';
const HOME_SCROLL_KEY = 'ds:home-scroll';

const cachedHomeGames = () => {
  try {
    const slugs = JSON.parse(sessionStorage.getItem(HOME_GAMES_KEY) || 'null');
    if (!Array.isArray(slugs) || !slugs.length) return null;
    const bySlug = new Map(GAME_LINKS.map((game) => [game.slug, game]));
    const games = slugs.map((slug) => bySlug.get(slug)).filter(Boolean);
    return games.length ? games : null;
  } catch {
    return null;
  }
};

const rememberHomeGames = (games) => {
  try {
    sessionStorage.setItem(HOME_GAMES_KEY, JSON.stringify(games.map((game) => game.slug)));
  } catch {
    /* private mode */
  }
};

const gamesFromPayload = (data) => {
  const listed = Array.isArray(data?.games) ? data.games : [];
  if (!listed.length) return GAME_LINKS;
  const bySlug = new Map(GAME_LINKS.map((game) => [game.slug, game]));
  const games = listed.filter((game) => game.enabled).map((game) => bySlug.get(game.slug)).filter(Boolean);
  rememberHomeGames(games);
  return games;
};

const cachedFeedScope = (user) => {
  const data = visitRead(user?.user_id, 'news');
  if (data?.scope === 'friends') return 'friends';
  if (data?.scope === 'everyone' || data?.scope === 'global') return 'global';
  return user?.feed_scope === 'friends' ? 'friends' : 'global';
};

const Home = () => {
  const user = useSelector(selectUser);
  const [games, setGames] = useState(() => {
    const cached = visitRead(user?.user_id, 'games');
    if (cached) return gamesFromPayload(cached);
    return cachedHomeGames();
  });
  const [scope, setScope] = useState(() => (user?.user_id ? cachedFeedScope(user) : 'global'));
  const [scopePending, setScopePending] = useState(false);
  const scrollerRef = useRef(null);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;

  const chooseScope = useCallback(async (next) => {
    if (next === scope || scopePending) return;
    if (next === 'friends' && !user?.user_id) {
      notifyLoginRequired('friends_feed');
      return;
    }
    const previous = scope;
    setScopePending(true);
    scopeRef.current = next;
    try {
      if (user?.user_id) {
        await saveFeedScope(next === 'friends' ? 'friends' : 'everyone');
      }
      setScope(next);
    } catch (err) {
      scopeRef.current = previous;
      setScope(previous);
      toast.error(err.message || 'Could not save the scope');
    } finally {
      setScopePending(false);
    }
  }, [scope, scopePending, user?.user_id]);

  useEffect(() => {
    if (!user?.user_id) {
      setScope('global');
      return undefined;
    }
    let cancelled = false;
    const started = scopeRef.current;
    fetchNews({ scope: started === 'friends' ? 'friends' : 'global' })
      .then((data) => {
        if (cancelled || scopeRef.current !== started) return;
        visitWrite(user.user_id, 'news', '', data);
        setScope(data?.scope === 'friends' ? 'friends' : 'global');
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.user_id]);

  useEffect(() => {
    const toTop = () => {
      const node = scrollerRef.current;
      if (node) node.scrollTop = 0;
      try {
        sessionStorage.setItem(HOME_SCROLL_KEY, '0');
      } catch {
        /* private mode */
      }
    };
    window.addEventListener('ds:home-top', toTop);
    return () => window.removeEventListener('ds:home-top', toTop);
  }, []);

  useEffect(() => {
    const node = scrollerRef.current;
    if (!node) return undefined;
    const save = () => {
      try {
        sessionStorage.setItem(HOME_SCROLL_KEY, String(node.scrollTop));
      } catch {
        /* private mode */
      }
    };
    node.addEventListener('scroll', save, { passive: true });
    return () => {
      save();
      node.removeEventListener('scroll', save);
    };
  }, []);

  useEffect(() => {
    if (user?.user_id) return undefined;
    setGames(guestHomeGames());
    const loadGames = (event) => {
      const listed = event?.detail?.games;
      if (Array.isArray(listed) && listed.length) {
        setGames(gamesFromPayload({ games: listed }));
        return;
      }
      setGames(guestHomeGames());
    };
    window.addEventListener('ds:games', loadGames);
    return () => window.removeEventListener('ds:games', loadGames);
  }, [user?.user_id]);

  useEffect(() => {
    if (!user?.user_id) return undefined;
    let cancelled = false;
    const loadGames = (event) => {
      const listed = event?.detail?.games;
      if (Array.isArray(listed) && listed.length) {
        if (!cancelled) setGames(gamesFromPayload({ games: listed }));
        return;
      }
      fetchMyGames()
        .then((data) => {
          visitWrite(user.user_id, 'games', '', data);
          if (!cancelled) setGames(gamesFromPayload(data));
        })
        .catch(() => {
          if (!cancelled) setGames((current) => current || GAME_LINKS);
        });
    };
    loadGames();
    window.addEventListener('ds:games', loadGames);
    return () => {
      cancelled = true;
      window.removeEventListener('ds:games', loadGames);
    };
  }, [user?.user_id]);

  useEffect(() => {
    if (!user?.user_id || guestImportUserId() !== String(user.user_id)) return undefined;
    markGuestImportTried(user.user_id);
    let cancelled = false;
    importGuestIntoAccount()
      .catch((err) => {
        if (!cancelled) toast.error(err.message || 'Scores stayed on this device');
      });
    return () => {
      cancelled = true;
    };
  }, [user?.user_id]);

  return (
    <div className="relative h-full min-h-0 w-full min-w-0 flex-1 overflow-hidden">
      <div ref={scrollerRef} data-testid="home-scroller" className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-y-contain">
        <div className="mx-auto w-full min-w-0 max-w-full">
          <div className="mx-auto w-full min-w-0 max-w-full lg:max-w-measure">
            <PasteDesk
              games={games || []}
              onOpenGame={openGame}
            />
          </div>
          <BoardGlance scope={scope} onScopeChange={chooseScope} />
          <div className="mx-auto w-full min-w-0 max-w-full lg:max-w-measure">
            <NewsDesk scope={scope} />
            <StreakDesk scope={scope} games={games} />
            <YouVsUsual games={games} />
            <JustPlayed scope={scope} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Home;
