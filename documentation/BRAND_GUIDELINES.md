# The Editorial Broadsheet

Visual source of truth for The Daily Score. Corners are square. There are no drop shadows, no Material Symbols, and no prototype desk switcher.

## Tokens

| Role | Token | Value |
| --- | --- | --- |
| Paper | `background`, `surface` | `#FBF9F5` |
| Archival inset | `inset` | `#F4F0E8` |
| Module | `module` | `#EFECE4` |
| Ink | `primary` | `#111111` |
| Button label | `on-primary` | `#FBF9F5` |
| Carmine | `secondary` | `#9E2A2B` |
| Charcoal | `muted` | `#4A4A4A` |
| Rule | `border` | `#E5E2DC` |
| Strong rule | `border-strong` | `#D8D4CC` |
| Error | `error` | `#BA1A1A` |
| Trophy gold | `trophy-gold` | `#A4842A` — New High / Podium 1st border |
| Trophy silver | `trophy-silver` | `#7A7A7A` — 2nd border |
| Trophy bronze | `trophy-bronze` | `#8A5A32` — 3rd border |

Night mode uses the same tokens. `html.night` swaps the values below. Carmine is lifted so kickers and the primary-button hover stay readable on ink.

| Role | Token | Night |
| --- | --- | --- |
| Paper | `background`, `surface` | `#111111` |
| Archival inset | `inset` | `#1A1916` |
| Module | `module` | `#22211E` |
| Ink | `primary` | `#FBF9F5` |
| Button label | `on-primary` | `#111111` |
| Carmine | `secondary` | `#C45C5C` |
| Charcoal | `muted` | `#B0ACA4` |
| Rule | `border` | `#2C2A26` |
| Strong rule | `border-strong` | `#322F2B` |
| Error | `error` | `#E07070` |
| Trophy gold | `trophy-gold` | `#D4B45A` |
| Trophy silver | `trophy-silver` | `#C0C0C0` |
| Trophy bronze | `trophy-bronze` | `#C48A5A` |

Carmine is for kickers, the active desk, the live dateline, and the hover state of a primary button. It does not fill large surfaces. Metal trophy borders are for New High and Podium seals only.

News Top Story and Regular Story panels use one documented color per catalog game, taken from that game’s mark:

| Game | Token | Value |
| --- | --- | --- |
| Map Tap | `game-map-tap` | `#1F7A6B` |
| Krillion | `game-krillion` | `#E85A7A` |
| Size it Up | `game-size-it-up` | `#E07A6A` |
| Wordle | `game-wordle` | `#6AAA64` |
| Redactle | `game-redactle` | `#5C6B7A` |
| Time Guesser | `game-time-guesser` | `#C45C4A` |
| Semantle | `game-semantle` | `#7B5EA7` |
| Farflung | `game-farflung` | `#C45C4A` |
| Eraly | `game-eraly` | `#8A5A32` |
| Fermi | `game-fermi` | `#E85A3A` |
| Noillirk | `game-noillirk` | `#E85A9A` |
| World Warp | `game-world-warp` | `#6B5CE0` |
| Travle | `game-travle` | `#2E7D4F` |
| MedRare | `game-medrare` | `#C45C7A` |
| Blird | `game-blird` | `#C4A035` |
| Krillion (NYC) | `game-krillion-nyc` | `#E07A2A` |
| Songless | `game-songless` | `#111111` |
| Closest To The Pin | `game-closest-to-the-pin` | `#2E7D4F` |
| Scorillion | `game-scorillion` | `#9E2A2B` |
| Deep Sleeper | `game-deep-sleeper` | `#C4A035` |
| Glyph | `game-glyph` | `#111111` |
| Globle | `game-globle` | `#C4452D` |
| Flagle | `game-flagle` | `#2F6FAD` |
| PaintSwirl | `game-paint-swirl` | `#C45C4A` |

Night mode keeps those game colors, except Songless and Glyph, which lift to paper `#FBF9F5`.

## Type

- **Newsreader** (`font-masthead`): masthead and headlines.
- **Inter** (`font-sans`): body and controls.
- **JetBrains Mono** (`font-mono`): scores, datelines, and puzzle numbers.

Kickers are uppercase Inter with tracking `0.12em`. Body columns stay within `68ch`. Headlines use `text-balance`.

## Shape and motion

Interactive elements, inputs, portraits, and images use `0` radius. Inputs use a 1px `border-strong` rule, paper fill, and an ink border on focus, with no glow. Section endings use a double rule: 1px ink, 2px gap, 1px ink. Motion reuses `animate-fade-up` and `animate-soft-pulse`. The developers landing logo ribbon uses `logo-marquee`, and it pauses on hover. Reduced motion leaves that ribbon still.

## Controls

- **Primary button:** square, ink fill, paper label, uppercase tracked Inter. Hover turns carmine.
- **Secondary button:** 1px ink rule, transparent fill, ink label. Hover inverts to ink fill and paper label.
- **Text link:** 1px ink underline, 2px offset. Hover shifts the underline and text to carmine.
- **Checkbox:** square, 1px ink rule, paper fill. Checked fills with ink and a paper mark. Disabled uses the strong rule and inset fill.

## Voice

Short labels, placeholders, button text, errors, and empty-state titles. Editorial decks may sit under a desk headline. Do not add a helper paragraph under an individual control.
