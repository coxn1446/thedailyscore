import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import GameLogo from '../Brand/GameLogo';
import { guestArchiveRows, guestEnabledSlugs, guestGameOrder } from '../../helpers/guestCache';
import { SCORE_POSTED, fetchArchive } from '../../helpers/scoreHelpers';
import { fetchMyGames } from '../../helpers/profileHelpers';
import { buildScoreLines, chartDay, inChartSpan, orderSeries } from '../../helpers/scoreChart';
import { selectUser } from '../../store/auth.reducer';
import { visitRead, visitWrite } from '../../utils/visitCache';

const SERIES = {
  'map-tap': { stroke: 'stroke-game-map-tap', fill: 'fill-game-map-tap' },
  krillion: { stroke: 'stroke-game-krillion', fill: 'fill-game-krillion' },
  'size-it-up': { stroke: 'stroke-game-size-it-up', fill: 'fill-game-size-it-up' },
  wordle: { stroke: 'stroke-game-wordle', fill: 'fill-game-wordle' },
  redactle: { stroke: 'stroke-game-redactle', fill: 'fill-game-redactle' },
  'time-guesser': { stroke: 'stroke-game-time-guesser', fill: 'fill-game-time-guesser' },
  semantle: { stroke: 'stroke-game-semantle', fill: 'fill-game-semantle' },
  farflung: { stroke: 'stroke-game-farflung', fill: 'fill-game-farflung' },
  eraly: { stroke: 'stroke-game-eraly', fill: 'fill-game-eraly' },
  fermi: { stroke: 'stroke-game-fermi', fill: 'fill-game-fermi' },
  noillirk: { stroke: 'stroke-game-noillirk', fill: 'fill-game-noillirk' },
  'world-warp': { stroke: 'stroke-game-world-warp', fill: 'fill-game-world-warp' },
  travle: { stroke: 'stroke-game-travle', fill: 'fill-game-travle' },
  medrare: { stroke: 'stroke-game-medrare', fill: 'fill-game-medrare' },
  blird: { stroke: 'stroke-game-blird', fill: 'fill-game-blird' },
  'krillion-nyc': { stroke: 'stroke-game-krillion-nyc', fill: 'fill-game-krillion-nyc' },
  songless: { stroke: 'stroke-game-songless', fill: 'fill-game-songless' },
  'closest-to-the-pin': { stroke: 'stroke-game-closest-to-the-pin', fill: 'fill-game-closest-to-the-pin' },
  scorillion: { stroke: 'stroke-game-scorillion', fill: 'fill-game-scorillion' },
  'deep-sleeper': { stroke: 'stroke-game-deep-sleeper', fill: 'fill-game-deep-sleeper' },
  glyph: { stroke: 'stroke-game-glyph', fill: 'fill-game-glyph' },
  globle: { stroke: 'stroke-game-globle', fill: 'fill-game-globle' },
  flagle: { stroke: 'stroke-game-flagle', fill: 'fill-game-flagle' },
  'paint-swirl': { stroke: 'stroke-game-paint-swirl', fill: 'fill-game-paint-swirl' },
  cinenerdle: { stroke: 'stroke-game-cinenerdle', fill: 'fill-game-cinenerdle' },
};

const styleOf = (slug) => SERIES[slug] || SERIES.krillion;

const WIDTH = 640;
const HEIGHT = 280;
const PAD_X = 28;
const PAD_TOP = 16;
const PAD_BOTTOM = 28;

const ScoreChart = ({ span = 'all', timeZone = 'UTC' }) => {
  const user = useSelector(selectUser);
  const cachedChart = visitRead(user?.user_id, 'chart');
  const [rows, setRows] = useState(() => cachedChart?.scores || null);
  const [order, setOrder] = useState(() => cachedChart?.order || []);
  const [hidden, setHidden] = useState(() => new Set());
  const [hiddenKey, setHiddenKey] = useState('');
  const [focus, setFocus] = useState(null);
  const [active, setActive] = useState(null);
  const [tip, setTip] = useState(null);
  const nameRef = useRef(null);
  const detailRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      if (!user?.user_id) {
        const enabled = guestEnabledSlugs();
        const scores = guestArchiveRows().filter((row) => !enabled || enabled.has(row.game?.slug));
        if (!cancelled) {
          setRows(scores);
          setOrder(guestGameOrder());
        }
        return;
      }
      Promise.all([fetchArchive({ view: 'chart' }), fetchMyGames().catch(() => ({ games: [] }))])
        .then(([archive, games]) => {
          const enabled = new Set((games.games || []).filter((game) => game.enabled).map((game) => game.slug));
          const scores = (archive.scores || []).filter((row) => !enabled.size || enabled.has(row.game?.slug));
          const nextOrder = (games.games || []).map((game) => game.slug);
          visitWrite(user.user_id, 'chart', '', { scores, order: nextOrder });
          if (cancelled) return;
          setRows(scores);
          setOrder(nextOrder);
        })
        .catch(() => {
          if (!cancelled) {
            setRows([]);
            setOrder([]);
          }
        });
    };
    load();
    window.addEventListener(SCORE_POSTED, load);
    return () => {
      cancelled = true;
      window.removeEventListener(SCORE_POSTED, load);
    };
  }, [user?.user_id]);

  const chart = useMemo(() => {
    if (!rows) return null;
    const scores = rows.filter((row) => inChartSpan(chartDay(row), span, timeZone));
    const built = buildScoreLines(scores);
    return { ...built, series: orderSeries(built.series, order) };
  }, [rows, order, span, timeZone]);

  useLayoutEffect(() => {
    if (!active || !nameRef.current || !detailRef.current || !chart) {
      setTip((current) => (current ? null : current));
      return;
    }
    if (typeof nameRef.current.getBBox !== 'function' || typeof detailRef.current.getBBox !== 'function') return;
    const nameBox = nameRef.current.getBBox();
    const detailBox = detailRef.current.getBBox();
    const width = Math.ceil(Math.max(nameBox.width, detailBox.width) + 16);
    const height = Math.ceil(nameBox.height + detailBox.height + 18);
    const spotX = PAD_X + active.x * (WIDTH - PAD_X * 2);
    const spotY = PAD_TOP + (1 - active.y) * (HEIGHT - PAD_TOP - PAD_BOTTOM);
    const x = Math.max(4, Math.min(spotX + 12, WIDTH - width - 4));
    const y = spotY - height - 8 < 4 ? spotY + 12 : spotY - height - 8;
    const next = {
      x,
      y,
      width,
      height,
      nameY: 8 + nameBox.height,
      detailY: 12 + nameBox.height + detailBox.height,
    };
    setTip((current) => (
      current
      && current.x === next.x
      && current.y === next.y
      && current.width === next.width
      && current.height === next.height
        ? current
        : next
    ));
  }, [active, chart]);

  if (!chart?.series.length) return null;
  const seriesKey = chart.series.map((series) => series.slug).join('|');
  if (seriesKey !== hiddenKey) {
    setHiddenKey(seriesKey);
    setHidden(new Set(chart.series.slice(1).map((series) => series.slug)));
  }
  const hiddenSlugs = seriesKey !== hiddenKey
    ? new Set(chart.series.slice(1).map((series) => series.slug))
    : hidden;
  const visible = chart.series.filter((series) => !hiddenSlugs.has(series.slug));

  const plotWidth = WIDTH - PAD_X * 2;
  const plotHeight = HEIGHT - PAD_TOP - PAD_BOTTOM;
  const pointAt = (point) => ({
    cx: PAD_X + point.x * plotWidth,
    cy: PAD_TOP + (1 - point.y) * plotHeight,
  });

  return (
    <section aria-label="Scores over time" className="mt-space-md border border-border bg-inset p-space-sm">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full" role="img">
        <line x1={PAD_X} y1={PAD_TOP + plotHeight} x2={WIDTH - PAD_X} y2={PAD_TOP + plotHeight} className="stroke-border" />
        {visible.map((series) => {
          const look = styleOf(series.slug);
          const line = series.points.map((point) => {
            const { cx, cy } = pointAt(point);
            return `${cx},${cy}`;
          }).join(' ');
          const dimmed = focus && focus !== series.slug;
          return (
            <g
              key={series.slug}
              className={dimmed ? 'opacity-20' : undefined}
              onMouseEnter={() => setFocus(series.slug)}
              onMouseLeave={() => setFocus(null)}
            >
              {series.points.length > 1 ? (
                <polyline
                  points={line}
                  fill="none"
                  strokeWidth="2"
                  className={look.stroke}
                />
              ) : null}
              {series.points.map((point) => {
                const { cx, cy } = pointAt(point);
                return (
                  <circle
                    key={point.scoreId}
                    cx={cx}
                    cy={cy}
                    r="6"
                    tabIndex="0"
                    className={`${look.fill} stroke-background`}
                    strokeWidth="2"
                    aria-label={`${point.name} ${point.on} ${point.label}`}
                    onMouseEnter={() => setActive(point)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(point)}
                    onBlur={() => setActive(null)}
                  />
                );
              })}
            </g>
          );
        })}
        <text x={PAD_X} y={HEIGHT - 8} className="fill-muted font-mono text-caption">{chart.start}</text>
        <text x={WIDTH - PAD_X} y={HEIGHT - 8} textAnchor="end" className="fill-muted font-mono text-caption">{chart.end}</text>
        {active ? (
          <g role="tooltip" pointerEvents="none" transform={tip ? `translate(${tip.x} ${tip.y})` : undefined}>
            {tip ? <rect width={tip.width} height={tip.height} className="fill-background stroke-primary" /> : null}
            <text ref={nameRef} x="8" y={tip ? tip.nameY : 0} className="fill-primary font-sans text-caption">{active.name}</text>
            <text ref={detailRef} x="8" y={tip ? tip.detailY : 0} className="fill-muted font-mono text-caption">{`${active.on} · ${active.label} · #${active.puzzle}`}</text>
          </g>
        ) : null}
      </svg>
      <ul className="mt-space-sm flex flex-wrap gap-space-sm">
        {chart.series.map((series) => {
          const shown = !hiddenSlugs.has(series.slug);
          return (
            <li key={series.slug}>
              <button
                type="button"
                aria-label={series.name}
                aria-pressed={shown}
                data-track={`Chart · ${series.name}`}
                onClick={() => {
                  setHidden((current) => {
                    const next = new Set(hiddenSlugs);
                    if (next.has(series.slug)) next.delete(series.slug);
                    else next.add(series.slug);
                    return next;
                  });
                  setActive((point) => (point?.name === series.name ? null : point));
                }}
                onMouseEnter={() => setFocus(series.slug)}
                onMouseLeave={() => setFocus(null)}
                className={`border p-space-xs ${
                  shown ? 'border-primary bg-inset' : 'border-transparent hover:border-border hover:bg-surface'
                } ${focus && focus !== series.slug ? 'opacity-20' : ''}`}
              >
                <GameLogo slug={series.slug} className="h-8 w-8" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default ScoreChart;
