import React from 'react';
import GameLogo from './GameLogo';

const frame = (className = 'h-8 w-8') => className;

const METAL_STROKE = {
  gold: 'stroke-trophy-gold',
  silver: 'stroke-trophy-silver',
  bronze: 'stroke-trophy-bronze',
};

const METAL_FILL = {
  gold: 'fill-trophy-gold',
  silver: 'fill-trophy-silver',
  bronze: 'fill-trophy-bronze',
};

const SealFrame = ({ metal = null }) => {
  const stroke = metal ? METAL_STROKE[metal] : 'stroke-current';
  return (
    <>
      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        className={stroke}
        strokeWidth="1.8"
        fill="none"
      />
      <rect
        x="4.5"
        y="4.5"
        width="15"
        height="15"
        className={stroke}
        strokeWidth="1"
        fill="none"
      />
    </>
  );
};

const parseTrophyId = (trophyId) => {
  const id = String(trophyId || '');
  const metalMatch = id.match(/^(new_high|podium)_(gold|silver|bronze)$/);
  if (metalMatch) return { kind: metalMatch[1], metal: metalMatch[2] };
  return { kind: id, metal: null };
};

export const FirstEditionSeal = ({ className = 'h-8 w-8' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <SealFrame />
    <path
      d="M11.1 8.2h1.8v8.6h-1.8V8.2zm0 0V7h3.8"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="miter"
      strokeLinecap="square"
    />
    <rect x="16.2" y="6.2" width="2.2" height="2.2" className="fill-secondary" />
  </svg>
);

export const FullDeskSeal = ({ className = 'h-8 w-8' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <SealFrame />
    <rect x="7" y="7" width="4.2" height="4.2" className="fill-current" />
    <rect x="12.8" y="7" width="4.2" height="4.2" className="fill-current" />
    <rect x="7" y="12.8" width="4.2" height="4.2" className="fill-current" />
    <rect x="12.8" y="12.8" width="4.2" height="4.2" className="fill-secondary" />
  </svg>
);

export const SevenStraightSeal = ({ className = 'h-8 w-8' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <SealFrame />
    <line x1="6.4" y1="16.8" x2="17.6" y2="16.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    {[6.8, 8.5, 10.2, 11.9, 13.6, 15.3, 17].map((x, index) => (
      <rect
        key={x}
        x={x}
        y="9.2"
        width="1"
        height="7.6"
        className={index === 6 ? 'fill-secondary' : 'fill-current'}
      />
    ))}
  </svg>
);

export const FiveGamesSeal = ({ className = 'h-8 w-8' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <SealFrame />
    <rect x="7.2" y="7.2" width="3" height="3" className="fill-current" />
    <rect x="13.8" y="7.2" width="3" height="3" className="fill-current" />
    <rect x="10.5" y="10.5" width="3" height="3" className="fill-secondary" />
    <rect x="7.2" y="13.8" width="3" height="3" className="fill-current" />
    <rect x="13.8" y="13.8" width="3" height="3" className="fill-current" />
  </svg>
);

const KindMark = ({ kind, metal }) => {
  const fill = METAL_FILL[metal] || 'fill-current';
  if (kind === 'new_high') {
    return <path d="M6.6 18L12 9L17.4 18H6.6z" className={fill} />;
  }
  if (kind === 'podium') {
    return (
      <>
        <rect x="6.2" y="14.6" width="3" height="3.6" className={fill} />
        <rect x="10.5" y="12" width="3" height="6.2" className={fill} />
        <rect x="14.8" y="9.2" width="3" height="9" className={fill} />
      </>
    );
  }
  return null;
};

export const MetalGameSeal = ({ className = 'h-8 w-8', metal = 'gold', kind = 'new_high', gameSlug = null }) => (
  <span aria-hidden="true" className={`relative inline-flex text-primary ${frame(className)}`}>
    <svg viewBox="0 0 24 24" className="absolute inset-0 h-full w-full" fill="none">
      <SealFrame metal={metal} />
      <KindMark kind={kind} metal={metal} />
    </svg>
    {gameSlug ? (
      <span className="relative z-10 flex h-full w-full items-start justify-center pt-space-xs">
        <GameLogo slug={gameSlug} className="h-2/5 w-2/5" />
      </span>
    ) : null}
  </span>
);

export const TROPHY_SEAL_TITLES = {
  first_filing: 'First Edition',
  daily_sweep: 'Full Desk',
  week_streak_7: 'Seven Straight',
  polyglot_5: '5 Games Played Today',
  new_high_gold: 'Gold New High',
  new_high_silver: 'Silver New High',
  new_high_bronze: 'Bronze New High',
  podium_gold: 'Gold Podium',
  podium_silver: 'Silver Podium',
  podium_bronze: 'Bronze Podium',
};

export const TROPHY_SEAL_DESCRIPTIONS = {
  first_filing: 'First score filed.',
  daily_sweep: 'Filed every game you play in one day.',
  week_streak_7: 'Filed on seven days in a row.',
  polyglot_5: 'Filed five scores in one day.',
  new_high_gold: 'Your best score in this game.',
  new_high_silver: 'Your second-best score in this game.',
  new_high_bronze: 'Your third-best score in this game.',
  podium_gold: 'Finished first globally for a day.',
  podium_silver: 'Finished second globally for a day.',
  podium_bronze: 'Finished third globally for a day.',
};

const GLOBAL_REGISTRY = {
  first_filing: FirstEditionSeal,
  daily_sweep: FullDeskSeal,
  week_streak_7: SevenStraightSeal,
  polyglot_5: FiveGamesSeal,
};

export const TROPHY_SEAL_IDS = [
  ...Object.keys(GLOBAL_REGISTRY),
  'new_high_gold',
  'new_high_silver',
  'new_high_bronze',
  'podium_gold',
  'podium_silver',
  'podium_bronze',
];

export const trophySealFor = (trophyId) => {
  const { kind, metal } = parseTrophyId(trophyId);
  if (metal) {
    return (props) => (
      <MetalGameSeal
        {...props}
        metal={metal}
        kind={kind}
        gameSlug={props.gameSlug}
      />
    );
  }
  return GLOBAL_REGISTRY[trophyId] || null;
};

export const TrophySeal = ({ trophyId, className = 'h-8 w-8', title, gameSlug = null }) => {
  const { kind, metal } = parseTrophyId(trophyId);
  const label = title || TROPHY_SEAL_TITLES[trophyId] || trophyId;
  if (metal) {
    return (
      <span title={title === '' ? undefined : label} className="inline-flex text-primary">
        <MetalGameSeal className={className} metal={metal} kind={kind} gameSlug={gameSlug} />
      </span>
    );
  }
  const Mark = GLOBAL_REGISTRY[trophyId];
  if (!Mark) return null;
  return (
    <span title={title === '' ? undefined : label} className="inline-flex text-primary">
      <Mark className={className} />
    </span>
  );
};

export default TrophySeal;
