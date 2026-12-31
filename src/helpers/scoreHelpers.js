import { ordinal } from '../utils/ordinal';
import { formatPuzzleDay } from '../utils/relativeTime';
import { sendBeacon } from './beacon';
import { apiJson } from './sessionClient';

const request = (url, options = {}) => apiJson(url, options);

export const SCORE_POSTED = 'ds:score';

export const previewScore = (paste, timezone) =>
  request('/api/scores/preview', {
    method: 'POST',
    body: JSON.stringify(timezone ? { paste, timezone } : { paste }),
  });

export const postScore = (paste, groups, imageUrl, caption) => {
  const body = groups === undefined ? { paste } : { paste, groups };
  if (imageUrl) body.image_url = imageUrl;
  if (typeof caption === 'string' && caption.trim()) body.caption = caption.trim();
  return request('/api/scores', {
    method: 'POST',
    body: JSON.stringify(body),
  });
};

export const fetchBests = () => request('/api/scores/bests');

export const fetchGazette = () => request('/api/scores/gazette');

export const fetchLoggedToday = () => request('/api/scores/logged-today');

export const fetchTodayScores = () => request('/api/scores/today');

export const fetchRecap = (period) => request(`/api/scores/recap?period=${period === 'week' ? 'week' : 'today'}`);

export const formatDuration = (seconds) => {
  if (seconds == null || Number.isNaN(Number(seconds))) return '';
  const total = Math.max(0, Math.round(Number(seconds)));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const clock = `${minutes}m${String(secs).padStart(2, '0')}s`;
  return hours ? `${hours}h${clock}` : clock;
};

export const formatHints = (value) => {
  if (value == null || Number.isNaN(Number(value))) return '';
  const num = Number(value);
  const shown = Number.isInteger(num) ? String(num) : num.toFixed(1);
  return `${shown} ${shown === '1' ? 'hint' : 'hints'}`;
};

export const formatMetrics = (durationSeconds, hints) => {
  const parts = [];
  if (durationSeconds != null && !Number.isNaN(Number(durationSeconds))) parts.push(formatDuration(durationSeconds));
  if (hints != null && !Number.isNaN(Number(hints))) parts.push(formatHints(hints));
  return parts.join(' · ');
};

export const formatGuesses = (guesses, solved, guessCap = 6) => {
  if (guessCap == null) {
    if (guesses == null || Number.isNaN(Number(guesses))) return '—';
    const num = Number(guesses);
    return Number.isInteger(num) ? String(num) : num.toFixed(1);
  }
  if (solved === false || guesses == null || Number.isNaN(Number(guesses))) return `X/${guessCap}`;
  const num = Number(guesses);
  const shown = Number.isInteger(num) ? String(num) : num.toFixed(1);
  return `${shown}/${guessCap}`;
};

export const formatBestGuesses = (value, guessCap = 6) => {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return formatGuesses(value, true, guessCap);
};

const capOf = (row) => {
  if (row?.game && Object.prototype.hasOwnProperty.call(row.game, 'guess_cap')) return row.game.guess_cap;
  if (row && Object.prototype.hasOwnProperty.call(row, 'guess_cap')) return row.guess_cap;
  return undefined;
};

export const formatScore = (value) => {
  if (value == null || value === '' || Number.isNaN(Number(value))) return '';
  const num = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(num)) return '';
  if (Number.isInteger(num)) return String(num);
  const text = num.toFixed(2);
  return text.endsWith('0') ? num.toFixed(1) : text;
};

const markOf = (row) => {
  if (row?.rank_basis === 'guesses') return formatGuesses(row.guesses, row.solved, capOf(row));
  return formatScore(row?.score);
};

const shareLine = (row) => {
  const mark = markOf(row);
  const snippet = typeof row?.snippet === 'string' ? row.snippet.trim() : '';
  if (row?.slug === 'noillirk') {
    const altitude = mark ? `${mark}m` : '';
    return snippet && altitude ? `${snippet}\n${altitude}` : altitude || snippet;
  }
  if (row?.slug === 'travle' && snippet) {
    const extra = formatResult(row);
    return extra ? `${snippet}\n${extra}` : snippet;
  }
  if ((row?.slug === 'krillion' || row?.slug === 'krillion-nyc' || row?.slug === 'map-tap' || row?.slug === 'time-guesser' || row?.slug === 'farflung' || row?.slug === 'eraly' || row?.slug === 'fermi' || row?.slug === 'hivemind' || row?.slug === 'world-warp' || row?.slug === 'medrare' || row?.slug === 'songless' || row?.slug === 'closest-to-the-pin' || row?.slug === 'scorillion' || row?.slug === 'deep-sleeper' || row?.slug === 'factoroid' || row?.slug === 'paint-swirl' || row?.slug === 'cinenerdle') && snippet) {
    return `${snippet}\n${mark}`;
  }
  return mark;
};

const authorLine = (user) => {
  const name = typeof user?.display_name === 'string' ? user.display_name.trim() : '';
  const handle = typeof user?.handle === 'string' ? user.handle.trim() : '';
  if (name && handle) return `${name} (@${handle})`;
  if (name) return name;
  if (handle) return `@${handle}`;
  return '';
};

export const formatScoreShare = (post, rank) => {
  const name = post?.game?.name || post?.name || 'Score';
  const puzzle = post?.puzzle_number != null ? ` #${post.puzzle_number}` : '';
  const result = formatResult({
    ...post,
    rank_basis: post?.game?.rank_basis || post?.rank_basis,
    guess_cap: post?.game?.guess_cap ?? post?.guess_cap,
  });
  const snippet = typeof post?.snippet === 'string' ? post.snippet.trim() : '';
  const caption = typeof post?.caption === 'string' ? post.caption.trim() : '';
  const lines = [`The Daily Score | ${name}${puzzle}`];
  const by = authorLine(post?.user);
  if (by) lines.push(by);
  if (result) lines.push(result);
  if (snippet && snippet !== result) lines.push(snippet);
  if (caption) lines.push(caption);
  if (rank != null && rank !== '') lines.push(`Rank ${rank}`);
  if (post?.score_id != null) lines.push(`https://thedailyscore.site/post/${post.score_id}`);
  return concealLinkPreviews(lines.join('\n\n'));
};

export const formatGlanceCopy = ({ name, scope, entries, url } = {}) => {
  const title = name ? `The Daily Score | ${name}` : 'The Daily Score';
  const who = scope === 'friends' ? 'Friends' : 'Global';
  const groups = [];
  for (const entry of Array.isArray(entries) ? entries : []) {
    const last = groups[groups.length - 1];
    if (last && Number(last.rank) === Number(entry?.rank)) last.players.push(entry);
    else groups.push({ rank: entry?.rank, players: [entry] });
  }
  const blocks = groups.map((group) => {
    const people = group.players.map((entry) => authorLine(entry)).filter(Boolean).join(' and ');
    const rank = group.rank != null ? ordinal(group.rank) : '';
    const head = [rank, people].filter(Boolean).join(' ');
    const result = typeof group.players[0]?.result === 'string' ? group.players[0].result.trim() : '';
    const snippets = [...new Set(group.players
      .map((entry) => (typeof entry?.snippet === 'string' ? entry.snippet.trim() : ''))
      .filter((snippet) => snippet && snippet !== result))];
    return [head, result, snippets.join('\n')].filter(Boolean).join('\n');
  }).filter(Boolean);
  return concealLinkPreviews([title, `Today · ${who}`, ...blocks, url].filter(Boolean).join('\n\n'));
};

const textLink = (url) => {
  const bare = String(url).replace(/^\.+/, '').replace(/\.+$/, '');
  return `.${bare}.`;
};

// Periods on both sides stop Messages from turning the address into a preview.
const concealLinkPreviews = (text) => text.replace(/https?:\/\/[^\s]+/gi, (token) => {
  const tail = token.match(/[)\]>,]+$/)?.[0] ?? '';
  const url = token.slice(0, token.length - tail.length);
  return `${textLink(url)}${tail}`;
});

export const formatTodayCopy = ({ on, scores } = {}) => {
  const date = formatPuzzleDay(on);
  const header = date ? `The Daily Score | ${date}` : 'The Daily Score';
  const blocks = (scores || []).map((row) => `${row.name}\n${shareLine(row)}`);
  return concealLinkPreviews([header, ...blocks, 'https://thedailyscore.site'].join('\n\n'));
};

export const fetchArchive = ({ game, sort, offset, limit, view } = {}) => {
  const params = new URLSearchParams();
  if (view) params.set('view', view);
  if (game) params.set('game', game);
  if (sort) params.set('sort', sort);
  if (offset) params.set('offset', String(offset));
  if (limit) params.set('limit', String(limit));
  const query = params.toString();
  return request(`/api/scores/archive${query ? `?${query}` : ''}`);
};

export const deleteScore = (scoreId) => request(`/api/scores/${scoreId}`, { method: 'DELETE' }).then((data) => {
  sendBeacon({ event: 'element_click', element: 'Score Deleted', score_id: Number(scoreId) });
  return data;
});

export const updateScoreGroups = (scoreId, groups) =>
  request(`/api/scores/${scoreId}/groups`, {
    method: 'PATCH',
    body: JSON.stringify({ groups }),
  });

const onePlace = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const rounded = Math.round(num * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
};

const percentPlace = (value) => `${(Math.round(Number(value) * 10) / 10).toFixed(1)}%`;

export const weightExplanation = (game = {}, entry = null) => {
  if (game.slug === 'redactle') {
    const solves = Number(entry?.solves);
    const attempts = solves + (Number(entry?.gave_up) || 0);
    const possible = Number(entry?.possible);
    const average = entry?.average;
    if (average != null && entry?.attempt_percent != null && entry?.solve_percent != null) {
      return `Average of solved puzzles (${onePlace(average)}) * attempt percentage (${percentPlace(entry.attempt_percent)}) * solve percentage (${percentPlace(entry.solve_percent)})`;
    }
    if (average != null && solves > 0 && attempts > 0 && possible > 0) {
      const attempt = (possible / attempts) * 100;
      const solve = (attempts / solves) * 100;
      return `Average of solved puzzles (${onePlace(average)}) * attempt percentage (${percentPlace(attempt)}) * solve percentage (${percentPlace(solve)})`;
    }
    return 'Average of solved puzzles * attempt percentage * solve percentage.';
  }
  if (game.slug === 'songless') {
    return 'Sum of the five lists. 0.1s is 1, 0.5s is 2, 2s is 3, 8s is 5, 15s is 7, a give-up is 13, and a missing list is 20. Lower is better. Above 75% of days multiplies by 1, from 50% through 75% by 1.25, from 25% up to 50% by 1.5, and under 25% by 2.';
  }
  if (game.slug === 'fermi') {
    return 'Average multiple. Lower is better. Above 75% of days multiplies by 1, from 50% through 75% by 1.25, from 25% up to 50% by 1.5, and under 25% by 2.';
  }
  if (game.slug === 'travle') {
    return 'Average extra guesses. Lower is better. Above 75% of days multiplies by 1, from 50% through 75% by 1.25, from 25% up to 50% by 1.5, and under 25% by 2.';
  }
  if (game.slug === 'wordle' || game.rank_basis === 'guesses') {
    const cap = Number(game.guess_cap);
    const miss = Number.isInteger(cap) && cap > 0 ? cap + 1 : 7;
    return `Average guesses. A miss counts as ${miss}. The days run from when this game was turned on. Above 75% multiplies by 1, from 50% through 75% by 1.25, from 25% up to 50% by 1.5, and under 25% by 2.`;
  }
  return 'Average score times the share of days filed since this game was turned on.';
};

export const formatResult = (result) => {
  const basis = result?.game?.rank_basis || result?.rank_basis;
  if (basis === 'guesses') return formatGuesses(result.guesses, result.solved, capOf(result));
  const mark = formatScore(result?.score);
  const slug = result?.game?.slug || result?.slug;
  if (slug === 'noillirk') return mark ? `${mark}m` : '';
  if (slug === 'world-warp') return mark ? `${mark}/5` : '';
  if (slug === 'travle') {
    if (result?.solved === false) return 'X';
    return mark !== '' ? `+${mark}` : '';
  }
  if (slug === 'songless') {
    if (result?.songless_total) return mark;
    return mark ? `${mark}s` : '';
  }
  return mark;
};
