import { clientTimezone } from './identity';
import { apiJson as request } from './sessionClient';
import { formatGuesses, formatResult, formatScore } from './scoreHelpers';
import { guestGameOn, guestGameOrder, readGuest } from './guestCache';

const isoInZone = (now, timeZone) => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
};

const numberOrNull = (value) => {
  if (value == null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const round1 = (value) => Math.round(Number(value) * 10) / 10;

const mean = (values) => {
  if (!values.length) return null;
  return round1(values.reduce((sum, value) => sum + value, 0) / values.length);
};

const solvedFlag = (value) => value !== false && value !== 'f';

const songlessValues = (row) => {
  const genres = Array.isArray(row?.genres) ? row.genres : [];
  return genres.map((genre) => Number(genre?.score)).filter((value) => Number.isFinite(value));
};

const todayUsualValue = (row) => {
  const basis = row?.rank_basis || row?.game?.rank_basis;
  const slug = row?.slug || row?.game?.slug;
  const cap = row?.guess_cap ?? row?.game?.guess_cap;
  if (basis === 'guesses') {
    if (!solvedFlag(row.solved) || row.guesses == null || Number.isNaN(Number(row.guesses))) {
      return cap == null ? null : Number(cap) + 1;
    }
    return Number(row.guesses);
  }
  if (slug === 'songless') {
    const values = songlessValues(row);
    if (values.length) return values.reduce((sum, value) => sum + value, 0) / values.length;
  }
  return numberOrNull(row.score);
};

const lowerBetter = (row) => {
  const basis = row?.rank_basis || row?.game?.rank_basis;
  const direction = row?.sort_direction || row?.game?.sort_direction;
  return basis === 'guesses' || direction === 'lower';
};

const beatsUsual = (today, usual, lower) => (lower ? today < usual : today > usual);

const barOf = (today, usual) => {
  if (today == null || usual == null) return 0;
  const span = Math.abs(usual) || 1;
  return Math.min(1, Math.abs(today - usual) / span);
};

export const presentUsualRow = (row) => {
  const basis = row?.rank_basis || row?.game?.rank_basis || 'score';
  const slug = row?.slug || row?.game?.slug;
  const name = row?.name || row?.game?.name || slug;
  const usual = basis === 'guesses' ? numberOrNull(row.usual_guesses ?? row.usual) : numberOrNull(row.usual_score ?? row.usual);
  const today = row.today_value != null ? numberOrNull(row.today_value) : todayUsualValue({ ...row, rank_basis: basis, slug });
  const prior = Number(row.prior_played) || 0;
  const solved = solvedFlag(row.solved);
  const first = prior < 1 || usual == null;
  const lower = lowerBetter({ ...row, rank_basis: basis });
  let outcome = row.outcome || 'first';
  let personalBest = row.personal_best === true;
  let bar = numberOrNull(row.bar) ?? 0;
  let delta = numberOrNull(row.delta);
  if (!row.outcome) {
    outcome = 'first';
    personalBest = false;
    bar = 0;
    delta = null;
    if (!first && (today != null || (!solved && (basis === 'guesses' || slug === 'travle')))) {
      delta = today == null ? null : round1(Math.abs(today - usual));
      if (!solved && (basis === 'guesses' || slug === 'travle')) {
        outcome = 'worse';
        bar = 1;
      } else if (today === usual) {
        outcome = 'even';
      } else if (beatsUsual(today, usual, lower)) {
        outcome = 'better';
        bar = barOf(today, usual);
      } else {
        outcome = 'worse';
        bar = barOf(today, usual);
      }
      const best = basis === 'guesses' ? numberOrNull(row.best_guesses ?? row.best) : numberOrNull(row.best_score ?? row.best);
      personalBest = solved && best != null && beatsUsual(today, best, lower);
    }
  }
  const displayScore = slug === 'songless' ? today : numberOrNull(row.score);
  return {
    slug,
    name,
    rank_basis: basis,
    guess_cap: (row.guess_cap ?? row.game?.guess_cap) == null ? null : Number(row.guess_cap ?? row.game?.guess_cap),
    sort_direction: row.sort_direction || row.game?.sort_direction || (basis === 'guesses' ? 'lower' : 'higher'),
    score: displayScore,
    guesses: row.guesses == null ? null : Number(row.guesses),
    solved,
    usual,
    today_value: today,
    best: basis === 'guesses' ? numberOrNull(row.best_guesses ?? row.best) : numberOrNull(row.best_score ?? row.best),
    prior_played: prior,
    outcome,
    personal_best: personalBest,
    bar,
    delta,
  };
};

const COUNT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

const countWord = (value) => COUNT_WORDS[value] || String(value);

const place = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  const rounded = round1(num);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
};

export const usualMark = (row) => {
  if (row?.rank_basis === 'guesses') return formatGuesses(row.guesses, row.solved, row.guess_cap);
  if (row?.slug === 'songless') {
    const mark = formatScore(row.score);
    return mark ? `${mark}s` : '';
  }
  return formatResult(row);
};

export const usualCaption = (row) => {
  if (!row) return '';
  if (row.outcome === 'first' || row.usual == null) return `First ${row.name}.`;
  const unit = row.rank_basis === 'guesses' ? ' guesses' : '';
  const usualLine = `Your usual is ${place(row.usual)}${unit}.`;
  if (row.solved === false && row.slug === 'travle') return `${usualLine} That's a miss.`;
  if (row.personal_best) return `${usualLine} Best you've ever done.`;
  if (row.outcome === 'even') return `${usualLine} That's your usual.`;
  const better = row.outcome === 'better';
  if (row.rank_basis === 'guesses') {
    if (row.delta === 0.5) return `${usualLine} Half a guess ${better ? 'better' : 'worse'}.`;
    if (row.delta === 1) return `${usualLine} One guess ${better ? 'better' : 'worse'}.`;
    return `${usualLine} That's ${place(row.delta)} guesses ${better ? 'better' : 'worse'}.`;
  }
  return `${usualLine} That's ${place(row.delta)} ${better ? 'better' : 'worse'}.`;
};

export const usualDeck = (games) => {
  const rows = Array.isArray(games) ? games : [];
  if (!rows.length) return '';
  if (rows.every((row) => row.outcome === 'first')) return 'First game today.';
  const compared = rows.filter((row) => row.outcome !== 'first');
  if (!compared.length) return '';
  const better = compared.filter((row) => row.outcome === 'better').length;
  const worse = compared.filter((row) => row.outcome === 'worse').length;
  const even = compared.filter((row) => row.outcome === 'even').length;
  const total = compared.length;
  if (better === total) {
    return total === 1 ? 'Better than usual.' : `Better than usual in all ${countWord(total)}.`;
  }
  if (worse === total) {
    return total === 1 ? 'Worse than usual.' : `Worse than usual in all ${countWord(total)}.`;
  }
  if (even === total) return 'Right on your usual.';
  if (better > 0) return `Better than usual in ${countWord(better)} of ${countWord(total)}.`;
  return `Worse than usual in ${countWord(worse)} of ${countWord(total)}.`;
};

export const fetchUsual = () => request('/api/scores/usual');

const priorValues = (rows, game) => {
  const basis = game.rank_basis === 'guesses' ? 'guesses' : 'score';
  if (basis === 'guesses') {
    return rows
      .filter((row) => solvedFlag(row.solved) && row.guesses != null)
      .map((row) => Number(row.guesses))
      .filter((value) => Number.isFinite(value));
  }
  return rows.flatMap((row) => {
    if (row.solved === false) return [];
    if (game.slug === 'songless') {
      const values = songlessValues(row);
      if (values.length) return values;
    }
    const value = Number(row.score);
    return Number.isFinite(value) ? [value] : [];
  });
};

export const guestUsual = (now = new Date()) => {
  const on = isoInZone(now, clientTimezone());
  const scores = readGuest().scores.filter((row) => guestGameOn(row.game?.slug || row.slug));
  const todayRows = [];
  const seen = new Set();
  scores.forEach((row) => {
    const slug = row.game?.slug;
    if (!slug || row.played_on !== on || seen.has(slug)) return;
    seen.add(slug);
    todayRows.push(row);
  });
  const order = new Map(guestGameOrder().map((slug, index) => [slug, index]));
  const games = todayRows
    .map((row) => {
      const game = row.game || {};
      const slug = game.slug;
      const prior = scores.filter((entry) => entry.game?.slug === slug && entry.played_on !== on);
      const values = priorValues(prior, { slug, rank_basis: game.rank_basis });
      const lower = game.rank_basis === 'guesses' || game.sort_direction === 'lower';
      const usual = mean(values);
      const best = values.length ? (lower ? Math.min(...values) : Math.max(...values)) : null;
      return presentUsualRow({
        slug,
        name: game.name || slug,
        rank_basis: game.rank_basis,
        guess_cap: game.guess_cap,
        sort_direction: game.sort_direction,
        score: row.score,
        guesses: row.guesses,
        solved: row.solved,
        genres: row.genres,
        usual_score: game.rank_basis === 'guesses' ? null : usual,
        usual_guesses: game.rank_basis === 'guesses' ? usual : null,
        best_score: game.rank_basis === 'guesses' ? null : best,
        best_guesses: game.rank_basis === 'guesses' ? best : null,
        prior_played: prior.length,
      });
    })
    .sort((a, b) => (order.get(a.slug) ?? order.size) - (order.get(b.slug) ?? order.size));
  return { on, games };
};
