# Trophy Seals

One-page construction kit for The Daily Score trophy seals. Chat is not the source of truth — revise this file when constants change.

## Sources

- `documentation/BRAND_GUIDELINES.md` — paper, ink, carmine, metal trophy tokens, square corners
- `src/components/Brand/Marks.jsx` — stroke language
- `src/components/Brand/GameLogo.jsx` — game mark inside metal seals
- Feed bottom-right (~32px) and Profile Trophy Case (~48px)

Metaphor language: printer’s marks, colophons, newspaper seals, metal edition borders. Not cups, medals, or app-store badges.

## Construction constants

| Rule | Value |
| --- | --- |
| viewBox | `0 0 24 24` |
| Stroke | `1.5`–`1.8`; miter joins; square caps |
| Global color | `currentColor` ink; carmine small accent only |
| Metal border | `trophy-gold` / `trophy-silver` / `trophy-bronze` on the double square rule |
| Metal kind | Same metal tokens on the kind mark (stroke peak / filled steps) |
| Outer seal | Double square rule at (2.5, 2.5) and (4.5, 4.5) |
| Feed size | `h-8 w-8` |
| Case size | `h-12 w-12` |

## Catalog

| trophy_id | Scope | Title pattern |
| --- | --- | --- |
| `first_filing` | Global | First Edition |
| `daily_sweep` | Global | Full Desk |
| `week_streak_7` | Global | Seven Straight |
| `polyglot_5` | Per puzzle day | 5 Games Played Today |
| `new_high_{gold\|silver\|bronze}` | Per game | `{Metal} New High · {Game}` |
| `podium_{gold\|silver\|bronze}` | Per game | `{Metal} Podium · {Game}` |

New High metal = personal place among the reader’s scores in that game (1 / 2 / 3).
Podium metal = global daily rank for that game on one `played_on` (1 / 2 / 3); same-day posts demote or clear that day’s place. Songless podium is Top Hits only.
5 Games Played Today is awarded on the fifth score filed for one puzzle day and stays on that post. A later day can earn it again.
Case listings aggregate podium day-rows into `award_count` per `(trophy_id, game)`.

## Imagery

Semantic axes (one channel each):

| Axis | Channel |
| --- | --- |
| Global milestone | Ink double rule + unique interior glyph |
| Kind (New High vs Podium) | Filled peak triangle vs three filled ascending steps |
| Metal (1st / 2nd / 3rd) | `trophy-*` on frame and kind mark |
| Game | `GameLogo` (`h-2/5`) at the top of the interior; kind band reads below |

Global glyphs (silhouette-separated):

- First Edition — edition `1` + carmine registration square
- Full Desk — 2×2 filled desk grid, one carmine cell
- Seven Straight — seven equal day ticks on a baseline; last tick carmine
- 5 Games Played Today — quincunx (dice-five) of squares; center carmine

Metal seals: metal double rule + kind band under the logo + `GameLogo`. Kind marks must stay distinct under a squint at feed size: solid peak ≠ solid steps.

## Reject list

Classic cup trophy, laurel, star burst, gradient medal, Material/SF Symbols, emoji, rounded pills, Reddit/Strava badge art, drop shadows, glow.

## Registry

`src/components/Brand/TrophySeals.jsx` + `trophySealFor` / `TrophySeal({ trophyId, gameSlug })`.

## Usage strip

`/dev/trophy-seals`

## Extension

New global trophy = map row + component + registry. New metal kind = ids × three metals + game scope in SQL check + evaluate rules.
