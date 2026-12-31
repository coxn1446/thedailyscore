import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import GameLogo from '../Brand/GameLogo';
import { PlusMark } from '../Brand/Marks';
import PasteModal from '../Home/PasteModal';
import { gameHref } from '../../helpers/gameCatalog';
import { groupByRank } from '../../helpers/boardHelpers';
import openGame from '../../helpers/openGame';
import { portraitInitial } from '../../helpers/portrait';
import { formatBestGuesses, formatGuesses, formatScore, weightExplanation } from '../../helpers/scoreHelpers';
import { inkButtonClass, ruleButtonClass } from '../Auth/AuthPageLayout';
import WeightTip from '../Groups/WeightTip';
import { formatPuzzleDay } from '../../utils/relativeTime';
import { ordinal } from '../../utils/ordinal';

const Portrait = ({ entry }) => {
  const initial = portraitInitial(entry.display_name || entry.handle || 'R');
  if (entry.portrait_url) {
    return <img src={entry.portrait_url} alt="" className="portrait h-8 w-8 shrink-0 border border-primary object-cover" />;
  }
  return (
    <span
      aria-hidden="true"
      className="portrait flex h-8 w-8 shrink-0 items-center justify-center border border-primary bg-background font-masthead text-body-md text-primary"
    >
      {initial}
    </span>
  );
};

const periodKicker = (period) => {
  if (period === 'week') return 'This week';
  if (period === 'all') return 'All time';
  if (period === 'custom') return 'Custom';
  return 'Today';
};

const emptyBoardTitle = (period) => {
  if (period === 'today') return 'Nothing filed today.';
  return 'Nothing filed.';
};

const PlayerIdentity = ({ entry, suffix, linked = true }) => {
  const name = entry.display_name || entry.handle;
  const href = entry.mine || entry.local || !entry.handle ? '/profile' : `/profile/${entry.handle}`;
  return (
    <span className="min-w-0 font-sans text-body-md text-primary">
      {linked ? (
        <Link
          to={href}
          className="underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
        >
          {name}
        </Link>
      ) : name}
      {suffix ? ` - ${suffix}` : null}
    </span>
  );
};

const formatStat = (value) => {
  if (value == null || Number.isNaN(Number(value))) return '—';
  const num = Number(value);
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
};

const shownScore = (value, slug) => (slug === 'fermi' ? (formatScore(value) || '—') : formatStat(value));

const scoreLabel = (entry, board) => {
  if (board?.rank_basis === 'guesses') return formatGuesses(entry.guesses, entry.solved, board.guess_cap);
  if (board?.slug === 'travle' && entry.solved === false) return 'X';
  return shownScore(entry.score, board?.slug);
};

const entriesFor = (board, period) => {
  if (!board) return [];
  if (period === 'week') return board.weekly_entries || [];
  if (period === 'all') return board.all_time_entries || [];
  if (period === 'custom') return board.custom_entries || [];
  return board.daily_entries || board.entries || [];
};

const listFor = (board, period, kind) => {
  if (!board) return [];
  if (period === 'week' && kind === 'scores') return board.weekly_scores || board.weekly_entries || [];
  if (period === 'week') return board.weekly_leaderboard || board.weekly_entries || [];
  if (period === 'all' && kind === 'scores') return board.all_time_scores || board.all_time_entries || [];
  if (period === 'all') return board.all_time_leaderboard || board.all_time_entries || [];
  return entriesFor(board, period);
};

const rankOf = (standing, period) => {
  if (!standing) return null;
  if (period === 'week') return standing.weekly_rank;
  if (period === 'all') return standing.all_time_rank;
  if (period === 'custom') return standing.custom_rank;
  return standing.daily_rank;
};

const groupMine = (players) => players.some((entry) => entry.mine);

const TiedPeople = ({ players, suffixFor }) => (
  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-space-sm">
    {players.map((entry) => (
      <span key={`${entry.user_id}-${entry.score_id ?? 'row'}`} className="flex min-w-0 items-center gap-space-sm">
        {entry.handle && !entry.local ? (
          <Link
            to={entry.mine ? '/profile' : `/profile/${entry.handle}`}
            aria-label={entry.display_name || entry.handle}
            className="shrink-0"
          >
            <Portrait entry={entry} />
          </Link>
        ) : entry.mine || entry.local ? (
          <Link to="/profile" aria-label={entry.display_name || 'Guest'} className="shrink-0">
            <Portrait entry={entry} />
          </Link>
        ) : (
          <Portrait entry={entry} />
        )}
        <PlayerIdentity entry={entry} suffix={suffixFor ? suffixFor(entry) : undefined} />
      </span>
    ))}
  </span>
);

const SummaryBoard = ({ entries, guessCap, game }) => (
  <div className="mt-space-md">
    <div className="grid grid-cols-4 gap-space-sm border-b border-border py-space-sm">
      <span className="font-sans text-kicker uppercase tracking-kicker text-muted">Player</span>
      <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">Best</span>
      <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">Avg</span>
      <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">Played</span>
    </div>
    <ol>
      {groupByRank(entries).map((group) => {
        const entry = group.players[0];
        const note = group.players.length === 1 && entry.possible != null
          ? `${entry.solves ?? 0}/${entry.possible} solved`
          : '';
        return (
          <li
            key={`${group.rank}-${group.players.map((player) => player.user_id).join('-')}`}
            className={`grid grid-cols-4 items-center gap-space-sm border-b border-border py-space-sm ${groupMine(group.players) ? 'bg-inset' : ''}`}
          >
            <span className="flex min-w-0 items-center gap-space-sm">
              <span className="w-10 shrink-0 font-mono text-body-md text-primary">{ordinal(group.rank)}</span>
              {group.players.length === 1 ? (
                <>
                  <Portrait entry={entry} />
                  <span className="min-w-0">
                    <PlayerIdentity entry={entry} />
                    {note ? <span className="block font-mono text-caption text-muted">{note}</span> : null}
                  </span>
                </>
              ) : (
                <TiedPeople players={group.players} />
              )}
            </span>
            <span className="text-right font-mono text-body-md text-primary">{formatBestGuesses(entry.best, guessCap)}</span>
            <span className="inline-flex items-center justify-end gap-space-xs text-right font-mono text-body-md text-primary">
              <span>{formatStat(entry.average)}</span>
              <WeightTip text={weightExplanation(game, entry)} />
            </span>
            <span className="text-right font-mono text-body-md text-primary">{entry.played ?? '—'}</span>
          </li>
        );
      })}
    </ol>
  </div>
);

const BoardEntries = ({ entries, board }) => (
  <ol className="mt-space-md">
    {groupByRank(entries).map((group) => {
      const entry = group.players[0];
      const when = formatPuzzleDay(entry.played_on);
      const postId = entry.layout === 'summary' || !entry.score_id ? null : entry.score_id;
      const mark = scoreLabel(entry, board);
      const openPost = group.players.length === 1 && postId && !entry.local;
      return (
        <li key={`${group.rank}-${group.players.map((player) => `${player.score_id ?? player.user_id}-${player.puzzle_number ?? 'mark'}`).join('-')}`}>
          <div className={`flex items-center gap-space-sm border-b border-border py-space-sm hover:bg-inset ${groupMine(group.players) ? 'bg-inset' : ''}`}>
            <span className="w-10 shrink-0 font-mono text-body-md text-primary">{ordinal(group.rank)}</span>
            {openPost ? (
              <Link
                to={`/post/${postId}`}
                className="flex min-w-0 flex-1 items-center gap-space-sm text-primary"
              >
                <Portrait entry={entry} />
                <span className="min-w-0 flex-1">
                  <PlayerIdentity entry={entry} suffix={when} linked={false} />
                </span>
                <span className="font-mono text-body-md underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary">
                  {mark}
                </span>
              </Link>
            ) : group.players.length === 1 ? (
              <>
                {entry.handle && !entry.local ? (
                  <Link
                    to={entry.mine ? '/profile' : `/profile/${entry.handle}`}
                    aria-label={entry.display_name || entry.handle}
                    className="shrink-0"
                  >
                    <Portrait entry={entry} />
                  </Link>
                ) : entry.mine || entry.local ? (
                  <Link to="/profile" aria-label={entry.display_name || 'Guest'} className="shrink-0">
                    <Portrait entry={entry} />
                  </Link>
                ) : (
                  <Portrait entry={entry} />
                )}
                <span className="min-w-0 flex-1">
                  <PlayerIdentity entry={entry} suffix={when} />
                </span>
                <span className="font-mono text-body-md text-primary">{mark}</span>
              </>
            ) : (
              <>
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-space-sm">
                  {group.players.map((player) => {
                    const playerPost = player.layout === 'summary' || !player.score_id || player.local
                      ? null
                      : player.score_id;
                    const label = (
                      <>
                        <Portrait entry={player} />
                        <PlayerIdentity entry={player} suffix={formatPuzzleDay(player.played_on)} linked={!playerPost} />
                      </>
                    );
                    return playerPost ? (
                      <Link
                        key={`${player.user_id}-${player.score_id}`}
                        to={`/post/${playerPost}`}
                        className="flex min-w-0 items-center gap-space-sm text-primary"
                      >
                        {label}
                      </Link>
                    ) : (
                      <span key={`${player.user_id}-${player.score_id ?? 'row'}`} className="flex min-w-0 items-center gap-space-sm">
                        {label}
                      </span>
                    );
                  })}
                </span>
                <span className="font-mono text-body-md text-primary">{mark}</span>
              </>
            )}
          </div>
        </li>
      );
    })}
  </ol>
);

const TotalBoard = ({ entries }) => (
  <div className="mt-space-md">
    <div className="flex gap-space-sm border-b border-border py-space-sm">
      <span className="min-w-0 flex-1 font-sans text-kicker uppercase tracking-kicker text-muted">Player</span>
      <span className="font-sans text-kicker uppercase tracking-kicker text-muted">Total</span>
    </div>
    <ol>
      {groupByRank(entries).map((group) => {
        const entry = group.players[0];
        return (
          <li
            key={`${group.rank}-${group.players.map((player) => player.user_id).join('-')}`}
            className={`flex items-center gap-space-sm border-b border-border py-space-sm ${groupMine(group.players) ? 'bg-inset' : ''}`}
          >
            <span className="w-10 shrink-0 font-mono text-body-md text-primary">{ordinal(group.rank)}</span>
            {group.players.length === 1 ? (
              <>
                <Portrait entry={entry} />
                <span className="min-w-0 flex-1"><PlayerIdentity entry={entry} /></span>
              </>
            ) : (
              <TiedPeople players={group.players} />
            )}
            <span className="font-mono text-body-md text-primary">{formatStat(entry.total ?? entry.score)}</span>
          </li>
        );
      })}
    </ol>
  </div>
);

const allTimeTip = (game, entry) => {
  const base = weightExplanation(game, entry);
  if (game?.slug === 'redactle' || entry?.multiplier == null) return base;
  return `${base} Multiplier ${formatStat(entry.multiplier)}%.`;
};

const AllTimeBoard = ({ entries, game, mark = 'All time' }) => {
  const solvedShare = game?.slug === 'redactle';
  const columns = solvedShare ? 'grid-cols-4' : 'grid-cols-3';
  return (
    <div className="mt-space-md">
      <div className={`${columns} grid gap-space-sm border-b border-border py-space-sm`}>
        <span className="font-sans text-kicker uppercase tracking-kicker text-muted">Player</span>
        <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">Average</span>
        {solvedShare ? (
          <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">Solved</span>
        ) : null}
        <span className="text-right font-sans text-kicker uppercase tracking-kicker text-muted">{mark}</span>
      </div>
      <ol>
        {groupByRank(entries).map((group) => {
          const entry = group.players[0];
          return (
          <li
            key={`${group.rank}-${group.players.map((player) => player.user_id).join('-')}`}
            className={`${columns} grid items-center gap-space-sm border-b border-border py-space-sm ${groupMine(group.players) ? 'bg-inset' : ''}`}
          >
            <span className="flex min-w-0 items-center gap-space-sm">
              <span className="w-10 shrink-0 font-mono text-body-md text-primary">{ordinal(group.rank)}</span>
              {group.players.length === 1 ? (
                <>
                  <Portrait entry={entry} />
                  <PlayerIdentity entry={entry} />
                </>
              ) : (
                <TiedPeople players={group.players} />
              )}
            </span>
            <span className="text-right font-mono text-body-md text-primary">{shownScore(entry.average, game?.slug)}</span>
            {solvedShare ? (
              <span className="text-right font-mono text-body-md text-primary">
                {entry.possible != null ? `${entry.solves ?? 0}/${entry.possible}` : '—'}
              </span>
            ) : null}
            <span className="inline-flex items-center justify-end gap-space-xs text-right font-mono text-body-md text-primary">
              <span>{shownScore(entry.weighted ?? entry.score, game?.slug)}</span>
              <WeightTip text={allTimeTip(game, entry)} />
            </span>
          </li>
          );
        })}
      </ol>
    </div>
  );
};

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

const pasteClass = `${inkButtonClass} shrink-0 items-center justify-center gap-space-xs`;

const playClass = `${ruleButtonClass} shrink-0 items-center justify-center gap-space-xs`;

const tabClass = (active) =>
  `px-space-sm py-space-xs font-sans text-caption font-bold uppercase tracking-kicker ${
    active ? 'bg-primary text-on-primary' : 'bg-background text-muted hover:text-primary'
  }`;

const BoardRegister = ({
  board,
  standing,
  period,
  view = '',
  onView,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}) => {
  const leaderboardPeriod = period === 'week' || period === 'all';
  const defaultView = board?.rank_basis === 'guesses' ? 'board' : 'scores';
  const activeView = view === 'scores' || view === 'board' ? view : defaultView;
  const showBoard = leaderboardPeriod && activeView === 'board';
  const entries = showBoard ? listFor(board, period, 'board') : listFor(board, period, 'scores');
  const wordleWeek = showBoard && period === 'week' && board?.rank_basis === 'guesses';
  const fermiWeek = showBoard && period === 'week' && board?.slug === 'fermi';
  const pointsWeek = showBoard && period === 'week' && board?.rank_basis !== 'guesses' && !fermiWeek;
  const allTimeBoard = showBoard && period === 'all';
  const mine = rankOf(standing, period);
  const href = gameHref(board?.slug);
  const [pasteOpen, setPasteOpen] = useState(false);

  return (
    <section
      data-testid="board-register"
      className={`mt-space-lg max-w-measure border-t-2 pt-space-md ${GAME_TOP_RULE[board?.slug] || 'border-t-primary'}`}
    >
      <div className="flex flex-wrap items-center gap-space-sm">
        <GameLogo slug={board?.slug} className="h-8 w-8" />
        <h1 className="min-w-0 font-masthead text-headline-lg text-primary text-balance">{board?.name || 'Board'}</h1>
        <div className="ml-auto flex shrink-0 items-center gap-space-sm">
          <button
            type="button"
            data-track="Paste Score"
            onClick={() => setPasteOpen(true)}
            className={pasteClass}
          >
            Paste Score
          </button>
          {href ? (
            <a href={href} data-game={board?.slug || ''} target="_blank" rel="noreferrer" onClick={openGame} className={playClass}>
              Play Game
              <PlusMark className="h-4 w-4" />
            </a>
          ) : null}
        </div>
      </div>
      {pasteOpen ? <PasteModal onClose={() => setPasteOpen(false)} /> : null}
      {mine != null ? (
        <p className="mt-space-sm font-mono text-body-md text-primary">{ordinal(mine)}</p>
      ) : null}
      <div className="double-rule mt-space-lg" />
      <p className="mt-space-lg font-sans text-kicker uppercase tracking-kicker text-secondary">
        {periodKicker(period)}
      </p>
      {leaderboardPeriod ? (
        <nav aria-label="Board" className="mt-space-md inline-flex border border-border-strong">
          {[{ id: 'scores', label: 'Scores' }, { id: 'board', label: 'Leaderboard' }].map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={activeView === item.id}
              onClick={() => onView?.(item.id)}
              className={tabClass(activeView === item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      ) : null}
      {entries.length ? (
        wordleWeek ? <SummaryBoard entries={entries} guessCap={board?.guess_cap} game={board} />
          : fermiWeek ? <AllTimeBoard entries={entries} game={board} mark="Score" />
            : pointsWeek ? <TotalBoard entries={entries} />
              : allTimeBoard ? <AllTimeBoard entries={entries} game={board} />
                : <BoardEntries entries={entries} board={board} />
      ) : (
        <h2 className="mt-space-sm font-masthead text-headline-md text-primary">{emptyBoardTitle(period)}</h2>
      )}
      {period === 'all' && hasMore ? (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={loadingMore}
          className={`mt-space-lg ${ruleButtonClass}`}
        >
          {loadingMore ? 'Loading' : 'Load more'}
        </button>
      ) : null}
    </section>
  );
};

export default BoardRegister;
