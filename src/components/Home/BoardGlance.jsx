import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import GameLogo from '../Brand/GameLogo';
import { CopyMark } from '../Brand/Marks';
import Loading from '../Loading/Loading';
import { fetchBoardGlance, groupByRank } from '../../helpers/boardHelpers';
import { FRIENDS_EVENT } from '../../helpers/friendHelpers';
import { portraitInitial } from '../../helpers/portrait';
import { mergeGuestIntoGlance } from '../../helpers/guestBoard';
import { guestEnabledSlugs, guestGameOrder } from '../../helpers/guestCache';
import {
  SCORE_POSTED,
  formatBestGuesses,
  formatGlanceCopy,
  formatGuesses,
  formatResult,
  formatScore,
} from '../../helpers/scoreHelpers';
import { copyText } from '../../utils/copyText';
import { selectUser } from '../../store/auth.reducer';
import { SONGLESS_VIEWS } from '../../helpers/songlessScore';
import { visitRead, visitWrite } from '../../utils/visitCache';

const SCOPES = [
  { id: 'global', label: 'Global' },
  { id: 'friends', label: 'Friends' },
];

const DESKTOP_QUERY = '(min-width: 1024px)';

const GAME_TOP_RULE = {
  'map-tap': 'border-t-game-map-tap',
  krillion: 'border-t-game-krillion',
  'size-it-up': 'border-t-game-size-it-up',
  wordle: 'border-t-game-wordle',
  redactle: 'border-t-game-redactle',
  'time-guesser': 'border-t-game-time-guesser',
  semantle: 'border-t-game-semantle',
  farflung: 'border-t-game-farflung',
  eraly: 'border-t-game-eraly',
  fermi: 'border-t-game-fermi',
  noillirk: 'border-t-game-noillirk',
  'world-warp': 'border-t-game-world-warp',
  travle: 'border-t-game-travle',
  medrare: 'border-t-game-medrare',
  blird: 'border-t-game-blird',
  'krillion-nyc': 'border-t-game-krillion-nyc',
  songless: 'border-t-game-songless',
  'closest-to-the-pin': 'border-t-game-closest-to-the-pin',
  scorillion: 'border-t-game-scorillion',
  'deep-sleeper': 'border-t-game-deep-sleeper',
  glyph: 'border-t-game-glyph',
  globle: 'border-t-game-globle',
  flagle: 'border-t-game-flagle',
  'paint-swirl': 'border-t-game-paint-swirl',
  cinenerdle: 'border-t-game-cinenerdle',
};

const scopeClass = (active) =>
  `px-space-md py-space-xs font-sans text-caption font-bold uppercase tracking-kicker ${
    active ? 'bg-primary text-on-primary' : 'bg-background text-muted hover:text-primary'
  }`;

const chipClass = (active) =>
  `px-space-sm py-space-xs font-sans text-caption font-bold uppercase tracking-kicker ${
    active ? 'bg-primary text-on-primary' : 'bg-inset text-muted hover:text-primary'
  }`;

const periodValue = (bag, period) => {
  if (!bag) return null;
  if (period === 'week') return bag.week;
  if (period === 'all') return bag.all;
  return bag.today;
};

const applyGames = (current, games) => {
  if (!Array.isArray(current) || !Array.isArray(games) || !games.length) return current;
  const order = new Map(games.map((game, index) => [game.slug, index]));
  const enabled = new Map(games.map((game) => [game.slug, game.enabled !== false]));
  return [...current]
    .map((row) => (enabled.has(row.slug) ? { ...row, enabled: enabled.get(row.slug) } : row))
    .sort((a, b) => (order.get(a.slug) ?? order.size) - (order.get(b.slug) ?? order.size));
};

const stampGuestGames = (rows) => {
  const enabled = guestEnabledSlugs();
  const games = guestGameOrder().map((slug) => ({
    slug,
    enabled: !enabled || enabled.has(slug),
  }));
  return applyGames(rows, games);
};

const nameOf = (entry) => entry?.display_name || entry?.handle || 'Reader';

const Portrait = ({ entry, className = 'h-8 w-8' }) => {
  const initial = portraitInitial(nameOf(entry));
  if (entry?.portrait_url) {
    return (
      <img
        src={entry.portrait_url}
        alt=""
        className={`portrait shrink-0 border border-primary object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`portrait flex shrink-0 items-center justify-center border border-primary bg-background font-masthead text-body-md text-primary ${className}`}
    >
      {initial}
    </span>
  );
};

const entryMark = (entry, game, songlessView) => {
  if (!entry) return '—';
  if (game?.rank_basis === 'guesses') {
    if (entry.layout === 'summary') return formatBestGuesses(entry.best, game.guess_cap);
    return formatGuesses(entry.guesses, entry.solved, game.guess_cap);
  }
  if (entry.layout === 'summary') {
    return formatScore(entry.average ?? entry.weighted ?? entry.score) || '—';
  }
  return formatResult({
    ...entry,
    slug: game?.slug,
    rank_basis: game?.rank_basis,
    guess_cap: game?.guess_cap,
    game,
    songless_total: game?.slug === 'songless' && songlessView === 'all',
  }) || '—';
};

const GlancePerson = ({ entry, linkedPost, portraitOnly = false }) => {
  const label = entry.mine ? 'You' : nameOf(entry);
  const postHref = linkedPost && entry.score_id && entry.layout !== 'summary' ? `/post/${entry.score_id}` : null;
  const profileHref = entry.handle && !entry.mine && !entry.local ? `/profile/${entry.handle}` : '/profile';
  if (portraitOnly) {
    return (
      <Link
        to={postHref || profileHref}
        aria-label={label}
        className="shrink-0 text-primary"
      >
        <Portrait entry={entry} />
      </Link>
    );
  }
  if (postHref) {
    return (
      <Link
        to={postHref}
        className="flex min-w-0 items-center gap-space-sm text-primary"
      >
        <Portrait entry={entry} />
        <span className="min-w-0 truncate font-sans text-body-md underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary">
          {label}
        </span>
      </Link>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-space-sm">
      <Portrait entry={entry} />
      <Link
        to={profileHref}
        className="min-w-0 truncate font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
      >
        {label}
      </Link>
    </span>
  );
};

const GlanceRankLine = ({ group, mark, first = false }) => {
  const entry = group.players[0];
  const mine = group.players.some((player) => player.mine);
  const rankLabel = `${group.rank}.`;
  const lineClass = `flex items-center gap-space-sm ${first ? 'border-b border-border' : ''} px-space-md py-space-sm ${mine ? podiumMineClass({ mine: true, rank: group.rank }) : ''}`;
  if (group.players.length === 1 && entry.score_id && entry.layout !== 'summary') {
    return (
      <Link to={`/post/${entry.score_id}`} className={`${lineClass} text-primary`}>
        <span className="w-8 shrink-0 font-mono text-body-md">{rankLabel}</span>
        <Portrait entry={entry} />
        <span className="min-w-0 flex-1 truncate font-sans text-body-md underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary">
          {entry.mine ? 'You' : nameOf(entry)}
        </span>
        <span className="shrink-0 text-right font-mono text-caption text-muted underline decoration-muted underline-offset-2 hover:text-primary hover:decoration-primary">
          {mark(entry)}
        </span>
      </Link>
    );
  }
  if (group.players.length === 1) {
    return (
      <div className={lineClass}>
        <span className="w-8 shrink-0 font-mono text-body-md text-primary">{rankLabel}</span>
        <Portrait entry={entry} />
        <Link
          to={entry.handle && !entry.mine && !entry.local ? `/profile/${entry.handle}` : '/profile'}
          className="min-w-0 flex-1 truncate font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
        >
          {entry.mine ? 'You' : nameOf(entry)}
        </Link>
        <span className="shrink-0 text-right font-mono text-caption text-muted">{mark(entry)}</span>
      </div>
    );
  }
  return (
    <div className={lineClass}>
      <span className="w-8 shrink-0 font-mono text-body-md text-primary">{rankLabel}</span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-space-sm">
        {group.players.map((player) => (
          <GlancePerson
            key={`${player.user_id}-${player.score_id ?? player.rank}`}
            entry={player}
            linkedPost
            portraitOnly
          />
        ))}
      </span>
      <span className="shrink-0 text-right font-mono text-caption text-muted">{mark(entry)}</span>
    </div>
  );
};

const glanceBundle = (row, scope, songlessView) => {
  if (row.slug === 'songless' && row.boards?.[songlessView]) {
    const pack = row.boards[songlessView];
    if (scope === 'friends') {
      return pack.friends || {
        leaders: { today: [], week: [], all: [] },
        mine: { today: null, week: null, all: null },
      };
    }
    return pack.global || scopeBundle(row, scope);
  }
  return scopeBundle(row, scope);
};

const PODIUM_MINE = {
  1: 'bg-trophy-gold/20',
  2: 'bg-trophy-silver/20',
  3: 'bg-trophy-bronze/20',
};

const podiumMineClass = (entry) => {
  if (!entry?.mine) return '';
  return PODIUM_MINE[Number(entry.rank)] || '';
};

const scopeBundle = (row, scope) => {
  if (scope === 'friends') return row.friends || null;
  return row.global || {
    ranks: row.global_rank,
    players: row.players,
    leaders: { today: [], week: [], all: [] },
    mine: { today: null, week: null, all: null },
  };
};

export const GlanceCard = ({ row, period, scope }) => {
  const [songlessView, setSonglessView] = useState('all');
  const bundle = glanceBundle(row, scope, songlessView);
  const leaders = periodValue(bundle?.leaders, period) || [];
  const mine = periodValue(bundle?.mine, period);
  const groups = groupByRank(leaders);
  const bestGroup = groups[0] || null;
  const restGroups = groups.slice(1);
  const showYou = Boolean(mine) && !leaders.some((entry) => entry.mine || entry.user_id === mine.user_id);
  const boardHref = `/board?game=${encodeURIComponent(row.slug)}&period=${period}${
    scope === 'friends' ? '&scope=friends' : ''
  }${row.slug === 'redactle' || row.slug === 'semantle' ? '&hints=none' : ''}${
    row.slug === 'songless' ? `&category=${encodeURIComponent(songlessView)}` : ''
  }`;
  const mark = (entry) => entryMark(entry, row, songlessView);
  const youInPodium = Boolean(mine) && leaders.some((entry) => entry.mine || entry.user_id === mine.user_id);
  const copyRows = youInPodium || !mine ? leaders.slice(0, 3) : [...leaders.slice(0, 3), mine];
  const copyGlance = async () => {
    if (!copyRows.length) return;
    try {
      await copyText(formatGlanceCopy({
        name: row.name,
        scope,
        entries: copyRows.map((entry) => ({
          rank: entry.rank,
          display_name: entry.display_name,
          handle: entry.handle,
          result: mark(entry),
          snippet: entry.snippet,
        })),
        url: `https://thedailyscore.site${boardHref}`,
      }));
      toast.success('Copied');
    } catch (err) {
      toast.error(err.message || 'Could not copy');
    }
  };

  return (
    <article className={`flex h-full flex-col border border-border-strong border-t-2 bg-background ${GAME_TOP_RULE[row.slug] || 'border-t-primary'}`}>
      <div className="flex items-center gap-space-sm border-b border-border px-space-md py-space-sm">
        <Link
          to={boardHref}
          data-track="Open board"
          data-track-game={row.slug}
          className="flex min-w-0 flex-1 items-center gap-space-sm text-primary hover:text-secondary"
        >
          <GameLogo slug={row.slug} className="h-6 w-6" />
          <span className="font-masthead text-headline-md">{row.name}</span>
        </Link>
        {copyRows.length ? (
          <button
            type="button"
            aria-label={`Copy ${row.name}`}
            data-track="Copy leaderboard"
            data-track-game={row.slug}
            onClick={copyGlance}
            className="inline-flex shrink-0 text-primary hover:text-secondary"
          >
            <CopyMark />
          </button>
        ) : null}
      </div>
      {row.slug === 'songless' ? (
        <nav aria-label="Songless category" className="flex gap-space-xs overflow-x-auto overflow-y-hidden overscroll-x-contain border-b border-border px-space-md py-space-sm">
          {SONGLESS_VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={songlessView === item.id}
              data-track={`Songless · ${item.label}`}
              onClick={() => setSonglessView(item.id)}
              className={`${chipClass(songlessView === item.id)} shrink-0`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      ) : null}
      {bestGroup ? (
        <GlanceRankLine group={bestGroup} mark={mark} first />
      ) : (
        <p className="border-b border-border px-space-md py-space-md font-sans text-body-md text-muted">
          Nothing filed.
        </p>
      )}
      <ol className="flex-1">
        {restGroups.map((group) => (
          <li
            key={`${group.rank}-${group.players.map((player) => player.user_id).join('-')}`}
            className={`border-b border-border ${group.players.some((player) => player.mine) ? podiumMineClass({ mine: true, rank: group.rank }) : ''}`}
          >
            <GlanceRankLine group={group} mark={mark} />
          </li>
        ))}
      </ol>
      {showYou ? (
        <div className="mt-auto border-t border-border px-space-md">
          {mine.score_id && mine.layout !== 'summary' ? (
            <Link
              to={`/post/${mine.score_id}`}
              className="flex items-center gap-space-sm py-space-sm text-primary"
            >
              <span className="w-8 shrink-0 font-mono text-body-md">{mine.rank}.</span>
              <Portrait entry={mine} />
              <span className="min-w-0 flex-1 truncate font-sans text-body-md underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary">
                You
              </span>
              <span className="shrink-0 text-right font-mono text-caption text-muted underline decoration-muted underline-offset-2 hover:text-primary hover:decoration-primary">
                {mark(mine)}
              </span>
            </Link>
          ) : (
            <div className="flex items-center gap-space-sm py-space-sm">
              <span className="w-8 shrink-0 font-mono text-body-md text-primary">{mine.rank}.</span>
              <Portrait entry={mine} />
              <Link
                to="/profile"
                className="min-w-0 flex-1 truncate font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
              >
                You
              </Link>
              <span className="shrink-0 text-right font-mono text-caption text-muted">
                {mark(mine)}
              </span>
            </div>
          )}
        </div>
      ) : null}
    </article>
  );
};

const glanceColumns = (rows) => {
  const columns = [];
  for (let index = 0; index < rows.length; index += 3) {
    columns.push(rows.slice(index, index + 3));
  }
  return columns;
};

const pinRows = (rows, pinnedSlug) => {
  if (!pinnedSlug || !rows?.length) return rows || [];
  const pinned = rows.find((row) => row.slug === pinnedSlug);
  if (!pinned) return rows;
  return [pinned, ...rows.filter((row) => row.slug !== pinnedSlug)];
};

const glanceRows = (data, userId) => {
  const next = data?.rows || [];
  return userId ? next : mergeGuestIntoGlance(stampGuestGames(next));
};

const BoardGlance = ({ scope = 'global', onScopeChange }) => {
  const user = useSelector(selectUser);
  const [rows, setRows] = useState(() => {
    const cached = visitRead(user?.user_id, 'glance');
    return cached ? glanceRows(cached, user?.user_id) : null;
  });
  const [error, setError] = useState('');
  const [pinnedSlug, setPinnedSlug] = useState('');
  const [desktop, setDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(DESKTOP_QUERY).matches
  );
  const carouselRef = useRef(null);
  const period = 'today';
  const activeScope = scope === 'friends' ? 'friends' : 'global';

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const media = window.matchMedia(DESKTOP_QUERY);
    const sync = () => setDesktop(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = (event) => {
      const slug = event?.detail?.slug;
      if (typeof slug === 'string' && slug) setPinnedSlug(slug);
      const listed = event?.detail?.games;
      if (Array.isArray(listed) && listed.length) {
        setRows((current) => applyGames(current, listed));
        return;
      }
      setError('');
      fetchBoardGlance()
        .then((data) => {
          if (!data) return;
          visitWrite(user?.user_id, 'glance', '', data);
          if (cancelled) return;
          setRows(glanceRows(data, user?.user_id));
        })
        .catch((err) => {
          if (!cancelled) setError(err.message || 'Could not load the board.');
        });
    };
    load();
    window.addEventListener(SCORE_POSTED, load);
    window.addEventListener('ds:games', load);
    window.addEventListener(FRIENDS_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(SCORE_POSTED, load);
      window.removeEventListener('ds:games', load);
      window.removeEventListener(FRIENDS_EVENT, load);
    };
  }, [user?.user_id]);

  const ordered = useMemo(
    () => pinRows((rows || []).filter((row) => row.enabled !== false), pinnedSlug),
    [rows, pinnedSlug]
  );

  useEffect(() => {
    if (desktop || !pinnedSlug || !carouselRef.current) return;
    carouselRef.current.scrollLeft = 0;
  }, [desktop, pinnedSlug, ordered]);

  return (
    <section data-testid="board-glance" className="mt-space-lg w-full min-w-0 max-w-full pt-space-md">
      <div className="flex justify-center border-b border-border px-space-md pb-space-sm">
        <nav aria-label="Board scope" className="inline-flex border border-border-strong">
          {SCOPES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === activeScope}
              data-track={`Scope · ${item.label}`}
              onClick={() => onScopeChange?.(item.id)}
              className={scopeClass(item.id === activeScope)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
      {error ? (
        <p role="alert" className="mt-space-md font-sans text-body-md text-error">{error}</p>
      ) : null}
      {!rows && !error ? <Loading label="Setting type…" /> : null}
      {rows && ordered.length === 0 && !error ? (
        <p className="mt-space-md font-masthead text-headline-md text-primary">No games on.</p>
      ) : null}
      {ordered.length && !desktop ? (
        <div
          ref={carouselRef}
          data-testid="board-glance-carousel"
          className="mt-space-md flex w-full min-w-0 max-w-full snap-x snap-mandatory gap-space-md overflow-x-auto overflow-y-hidden overscroll-x-contain px-space-md pb-space-sm"
        >
          {ordered.map((row) => (
            <div key={row.slug} className="w-4/5 shrink-0 snap-center">
              <GlanceCard row={row} period={period} scope={activeScope} />
            </div>
          ))}
        </div>
      ) : null}
      {ordered.length && desktop ? (
        <div
          data-testid="board-glance-cards"
          className="mt-space-md flex w-full min-w-0 max-w-full snap-x snap-mandatory gap-space-md overflow-x-auto overflow-y-hidden overscroll-x-contain pb-space-sm"
        >
          {glanceColumns(ordered).map((column) => (
            <div
              key={column.map((row) => row.slug).join('-')}
              className="flex w-1/3 shrink-0 snap-start flex-col gap-space-md"
            >
              {column.map((row) => (
                <GlanceCard key={row.slug} row={row} period={period} scope={activeScope} />
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
};

export default BoardGlance;
