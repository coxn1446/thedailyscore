# Trophy Seals

One-page construction kit for The Daily Score trophy seals. Chat is not the source of truth — revise this file when constants change.

## Sources

- `documentation/BRAND_GUIDELINES.md` — paper, ink, carmine, metal trophy tokens, square corners
- `src/components/Brand/Marks.jsx` — stroke language
- `src/components/Brand/GameLogo.jsx` — game mark inside metal seals
- Feed seals in the bottom right under an Achievements kicker (~32px), without the game logo, and Profile Trophy Case (~48px)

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
| `daily_sweep` | Global | Full Desk. At least five games turned on, and every one of them filed that day |
| `week_streak_7` | Global | Seven Straight |
| `day_games_{bronze\|silver\|gold}` | Per local filing day | `{Metal} Games in a Day` |
| `filed_{1\|10\|100\|250\|1000}` | Global, one-shot | `{n} Games Played` |
| `game_filed_{1\|10\|100\|250\|1000}` | Per game, one-shot | `{n} Games · {Game}` |
| `new_high_{gold\|silver\|bronze}` | Per game | `{Metal} New High · {Game}` |
| `podium_{gold\|silver\|bronze}` | Per game | `{Metal} Podium · {Game}` |

New High metal = personal place among the reader’s scores in that game (1 / 2 / 3).
Podium metal = global daily rank for that game on one `played_on` (1 / 2 / 3); same-day posts demote or clear that day’s place. Songless podium is Top Hits only. Redactle podium is the no-hints board only. Semantle podium uses that score’s hint board.
Games in a Day is bronze at 3, silver at 5, and gold at 10 scores filed on the reader’s local day. Each metal stays on the post that crossed it.
Games Played is a one-shot total, and the same thresholds exist per game. Each threshold stays on the post that crossed it.
Case listings aggregate podium and day-game rows into `award_count` per `(trophy_id, game)`.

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
- Seven Straight — seven equal day ticks on a baseline; last tick carmine. One seal per Monday week, on the post that filed the seventh day
- Games in a Day — metal double rule and the numeral 3, 5, or 10
- Games Played — ink numeral; per-game seals add the game logo above it

Metal seals: metal double rule + kind band under the logo + `GameLogo`. Kind marks must stay distinct under a squint at feed size: solid peak ≠ solid steps.

## Reject list

Classic cup trophy, laurel, star burst, gradient medal, Material/SF Symbols, emoji, rounded pills, Reddit/Strava badge art, drop shadows, glow.

## Registry

`src/components/Brand/TrophySeals.jsx` + `trophySealFor` / `TrophySeal({ trophyId, gameSlug })`.

## Usage strip

`/dev/trophy-seals`

## Extension

New global trophy = map row + component + registry. New metal kind = ids × three metals + game scope in SQL check + evaluate rules.
