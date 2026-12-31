# Database Schema Documentation

Last Updated: 2026-12-31

Local database name: `thedailyscore`.

On shared Cloud SQL, set `search_path` to `qa` or `prod` before applying `server/db/schema.sql` or `npm run db:migrate`.

## Tables

### users

- **Purpose**: Account identity for sign-in and the handle gate before chrome.
- **Columns**:
  - user_id (SERIAL PRIMARY KEY)
  - email (VARCHAR(255) UNIQUE NOT NULL) — stored lowercase
  - handle (VARCHAR(24) UNIQUE) — lowercase; null until a Google or Apple account chooses one
  - password (VARCHAR(255)) — bcrypt hash; null for OAuth-only accounts
  - google_id (VARCHAR(255))
  - apple_id (VARCHAR(255))
  - display_name (VARCHAR(80))
  - timezone (VARCHAR(64) NOT NULL DEFAULT 'UTC') — IANA zone from the client at registration, handle claim, or profile
  - portrait_url (TEXT) — square portrait from `POST /api/uploads`
  - dispatch_mode (VARCHAR(16) NOT NULL DEFAULT 'preview') — `preview` or `auto`
  - remind_daily (BOOLEAN NOT NULL DEFAULT TRUE) — 8pm reminder when no score was posted on the local date
  - alert_crown (BOOLEAN NOT NULL DEFAULT TRUE) — push when someone else takes rank 1 on one game’s board
  - alert_new_member (BOOLEAN NOT NULL DEFAULT FALSE) — push when someone else joins a group
  - notifications (BOOLEAN NOT NULL DEFAULT TRUE) — account switch for every push
  - alert_likes (BOOLEAN NOT NULL DEFAULT TRUE) — likes on a score or a comment
  - alert_comments (BOOLEAN NOT NULL DEFAULT TRUE) — comments on a score
  - alert_mentions (BOOLEAN NOT NULL DEFAULT TRUE) — mentions
  - alert_friends (BOOLEAN NOT NULL DEFAULT TRUE) — friend requests and accepts
  - alert_top_story (BOOLEAN NOT NULL DEFAULT TRUE) — a new global Top Story
  - night_mode (BOOLEAN NOT NULL DEFAULT FALSE) — account switch for the ink edition
  - feed_scope (VARCHAR(16) NOT NULL DEFAULT 'everyone') — `everyone` or `friends` for the Home feed
  - is_admin (BOOLEAN NOT NULL DEFAULT FALSE) — Admin nav and the game-request desk
  - suspended (BOOLEAN NOT NULL DEFAULT FALSE)
  - tos_accepted_version (VARCHAR(32)) — the Terms version the reader accepted. Null until they accept the current terms
  - privacy_accepted_version (VARCHAR(32)) — the Privacy Policy version the reader accepted. Null until they accept the current policy
  - email_verified (BOOLEAN NOT NULL DEFAULT FALSE)
  - email_verify_token_hash (VARCHAR(64))
  - email_verify_expires_at (TIMESTAMPTZ)
  - password_reset_token_hash (VARCHAR(64))
  - password_reset_expires_at (TIMESTAMPTZ)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
  - updated_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - users_email_key — unique email
  - users_handle_key — unique handle
  - users_handle_idx — handle lookup
  - users_google_id_uidx — unique Google subject when present
  - users_apple_id_uidx — unique Apple subject when present
  - users_email_verify_token_hash_uidx
  - users_password_reset_token_hash_uidx
- **Checks**:
  - `users_handle_format` requires `^[a-z0-9_]{3,24}$` when handle is set
  - `users_dispatch_mode_check` allows `preview` or `auto`
  - `users_feed_scope_check` allows `everyone` or `friends`
- **Foreign Keys**: None
- **Triggers**: `users_set_updated_at` via `set_updated_at()`
- **Last Modified**: 2026-11-19

### games

- **Purpose**: Catalog of daily games. A new game is a row in this table plus one parser module registered in `server/parsers`. Ranking reads these columns; it does not hardcode titles. Parsers key off `slug`.
- **Columns**:
  - game_id (SERIAL PRIMARY KEY)
  - slug (VARCHAR(32) UNIQUE NOT NULL)
  - name (VARCHAR(40) UNIQUE NOT NULL)
  - sort_direction (VARCHAR(8) NOT NULL) — `lower` or `higher`
  - rank_basis (VARCHAR(16) NOT NULL) — `score` (a points total) or `guesses` (no points score)
  - board (VARCHAR(16) NOT NULL) — `daily` or `weekly`. Each game has its own board. There is no combined scoreboard.
  - min_entries (INTEGER) — kept on the catalog row. Wordle is 4. The board ranks every attempt and does not use this as a gate.
  - guess_cap (INTEGER) — solved guesses must fall inside 1..cap when set. Wordle is 6. Null means the guess count is open.
  - resets_at (TIME NOT NULL DEFAULT '00:00') — day boundary in the group timezone. Midnight for every current game.
  - sort_order (INTEGER NOT NULL) — switcher order
  - active (BOOLEAN NOT NULL DEFAULT TRUE) — false retires the game from the catalog. Old scores still open.
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW()) — when the catalog row was added. News announces an active game for 24 hours after this timestamp. Existing rows were backfilled to 2020-01-01 so they do not announce on migrate day.
- **Indexes**:
  - games_slug_key — unique slug
  - games_name_key — unique name
- **Checks**:
  - `games_sort_direction_check` allows `lower` or `higher`
  - `games_rank_basis_check` allows `score` or `guesses`
  - `games_board_check` allows `daily` or `weekly`
  - `games_min_entries_check` requires null or a positive count
  - `games_guess_cap_check` requires null or a positive cap
- **Foreign Keys**: None
- **Triggers**: None
- **Seed**:
  - Map Tap — `higher`, `score`, `daily`, resets `00:00`
  - Krillion — `higher`, `score`, `daily`, resets `00:00`
  - Size it Up — `higher`, `score`, `daily`, resets `00:00`
  - Wordle — `lower`, `guesses`, `weekly`, `min_entries` 4, `guess_cap` 6, resets `00:00`. The week runs Monday 00:00 to the next Monday 00:00 in the group timezone. `min_entries` stays on the row. The board no longer uses it as a gate. A longer range ranks a consistency-weighted average. A miss counts as 7 in that average.
  - Redactle — `lower`, `guesses`, `daily`, `guess_cap` null, resets `00:00`. Fewer guesses rank higher. A give-up keeps its guess count and ranks after every solve. A longer range averages solves only, then multiplies by the days since the game was turned on divided by the days filed, and by the days filed divided by the solves.
  - Time Guesser — `higher`, `score`, `daily`, resets `00:00`. The share total out of 50,000 is the score. Higher wins.
  - Semantle — `lower`, `guesses`, `daily`, no guess cap, resets `00:00`. Fewer guesses rank higher. A give-up keeps its guess count and ranks after every solve. #1 is 29 January 2022.
  - Farflung — `higher`, `score`, `daily`, resets `00:00`. The share total out of 500 km is the score. Higher wins. #1 is 5 October 2026.
  - Eraly — `higher`, `score`, `daily`, resets `00:00`. The share total out of 700 is the score. Higher wins. #1 is 16 October 2026.
  - Fermi — `lower`, `score`, `daily`, resets `00:00`. The score is the geometric mean of the three multiples, each capped at 1,000×. Lower wins. #1 is 27 July 2026.
  - Hivemind — `higher`, `score`, `daily`, resets `00:00`. The share total out of 1,000 is the score. Higher wins. #1 is 27 October 2026. `active` is false. Old scores still open. New pastes are unrecognized.
  - Noillirk — `higher`, `score`, `daily`, resets `00:00`. The score is the printed altitude in metres. Higher wins. Daily #1 is 27 September 2026. Classic and Endless are not filed.
  - World Warp — `higher`, `score`, `daily`, resets `00:00`. The score is maps correct out of five. Higher wins. No shared puzzle number; files on the upload day.
  - MedRare — `higher`, `score`, `daily`, resets `00:00`. The depth total is the score. Higher wins. #1 is 28 October 2026.
  - Blird — `lower`, `guesses`, `daily`, `guess_cap` 5, resets `00:00`. Fewer guesses rank higher. A miss counts as 6 in a longer-range average. No shared puzzle number; files on the upload day.
  - Krillion (NYC) — `higher`, `score`, `daily`, resets `00:00`. The printed points total is the score. Higher wins. #1 is 2 December 2026.
  - Songless — `lower`, `score`, `daily`, resets `00:00`. Each list stores seconds of audio. The podium sums 0.1s as 1, 0.5s as 2, 2s as 3, 8s as 5, 15s as 7, a give-up as 13, and a missing list as 20. Lower wins. The same total goes to whoever filed more lists, then to whoever filed first. Genre lists (Top Hits, Pop, Rock, Hip Hop, EDM) share this slug. `?category=all` is that total. A genre value ranks that list by seconds. A multi-category share files one score per list on the same row. Give-up stores 16. #1 is 29 August 2025.
  - Closest To The Pin — `higher`, `score`, `daily`, resets `00:00`. The total out of 300 is the score. Higher wins. The printed month and day is the puzzle day, and the puzzle number is that date as YYYYMMDD. A month and day still ahead of the reader uses the previous year.
  - Scorillion — `higher`, `score`, `daily`, resets `00:00`. The printed points total is the score. Higher wins. The share keeps its puzzle number and files on the upload day.
  - Deep Sleeper — `higher`, `score`, `daily`, resets `00:00`. The challenge token carries the points. Higher wins. #1 is 15 November 2026. The day resets at midnight Eastern. Unlimited runs are not filed.
  - Glyph — `lower`, `guesses`, `daily`, `guess_cap` 4, resets `00:00`. Fewer guesses rank higher. A miss counts as 5 in a longer-range average. #1 is 1 January 2026. The printed UTC date is the puzzle day. Challenge shares are not filed.
  - Travle — `lower`, `score`, `daily`, resets `00:00`. The extra guesses over the shortest route are the score. +0 is a perfect route. Lower wins. An unsolved share stores no score and `solved` false. #1 is 15 December 2022. Challenge and other maps are not filed.
  - Factoroid — `higher`, `score`, `daily`, resets `00:00`. The printed total out of 1000 is the score. Higher wins. The printed weekday, month, and day is the puzzle day, and the puzzle number is that date as YYYYMMDD. A month and day still ahead of the reader uses the previous year. First listed day for all-time possible days is 16 December 2026. `active` is false. Old scores still open. New pastes are unrecognized.
  - Globle — `lower`, `guesses`, `daily`, no guess cap, resets `00:00`. Fewer guesses rank higher. The printed date is the puzzle day, and the puzzle number is that date as YYYYMMDD. A share may start with Globle Stats, and the heat trail may wrap onto the next line. First listed day for all-time possible days is 26 January 2022. Practice, Unlimited, and unfinished shares are not filed.
  - Flagle — `lower`, `guesses`, `daily`, `guess_cap` 6, resets `00:00`. Fewer guesses rank higher. A miss counts as 7 in a longer-range average. #1 is 22 February 2022. Archive, challenge, and special-game shares are not filed.
  - PaintSwirl — `higher`, `score`, `daily`, resets `00:00`. The total out of 300 is the score. Higher wins. #1 is 27 November 2026. Practice and unfinished days are not filed.
  - CineNerdle — `lower`, `score`, `daily`, resets `00:00`. The swaps used are the score. Lower wins. #1 is 3 November 2022. A loss, Reversal, a community puzzle, and the other modes are not filed.
- **Last Modified**: 2026-12-31

### groups

- **Purpose**: A chartered syndicate. The timezone is the creator’s at charter and defines “today” for later feeds.
- **Columns**:
  - group_id (SERIAL PRIMARY KEY)
  - name (VARCHAR(80) NOT NULL)
  - tagline (VARCHAR(160))
  - timezone (VARCHAR(64) NOT NULL DEFAULT 'UTC')
  - invite_token (VARCHAR(64) UNIQUE NOT NULL)
  - archived (BOOLEAN NOT NULL DEFAULT FALSE) — hidden from directories; rejects new joins
  - created_by (INTEGER NOT NULL)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
  - updated_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - groups_invite_token_key — join by token
- **Checks**: None
- **Foreign Keys**:
  - created_by → users(user_id)
- **Triggers**: `groups_set_updated_at` via `set_updated_at()`
- **Last Modified**: 2026-09-27

### group_members

- **Purpose**: Who belongs to a group, as `curator` or `fellow`.
- **Columns**:
  - group_id (INTEGER NOT NULL)
  - user_id (INTEGER NOT NULL)
  - role (VARCHAR(16) NOT NULL) — `curator` or `fellow`
  - alert_messages (BOOLEAN NOT NULL DEFAULT TRUE) — push when someone else messages the parlor and this member has no socket
  - alert_scores (BOOLEAN NOT NULL DEFAULT TRUE) — push when someone else posts a score to the group
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - group_members_pkey — (group_id, user_id)
  - group_members_user_idx — directory lookup by reader
- **Checks**: `group_members_role_check` allows `curator` or `fellow`
- **Foreign Keys**:
  - group_id → groups(group_id) ON DELETE CASCADE
  - user_id → users(user_id)
- **Triggers**: None
- **Last Modified**: 2026-09-27

### group_games

- **Purpose**: Which catalog games a group tracks. Charter inserts one row per game. `enabled` is true for the games picked at charter. Turning a game off sets `enabled` to false and keeps the row so later scores are not deleted with the toggle.
- **Columns**:
  - group_id (INTEGER NOT NULL)
  - game_id (INTEGER NOT NULL)
  - enabled (BOOLEAN NOT NULL DEFAULT TRUE)
  - active_on (DATE) — the day this game was first turned on in the group. Attempt shares start here, not on the group’s charter day. Turning the game off does not clear it.
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
  - updated_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - group_games_pkey — (group_id, game_id)
- **Checks**: None
- **Foreign Keys**:
  - group_id → groups(group_id) ON DELETE CASCADE
  - game_id → games(game_id)
- **Triggers**: `group_games_set_updated_at` via `set_updated_at()`
- **Last Modified**: 2026-11-09

### scores

- **Purpose**: One parsed result per player, game, and puzzle. A second paste of that puzzle is rejected. Songless stores every genre on that row. A later paste may add a genre and does not change a genre already stored. An older puzzle number backfills that day. `score` is the points total when the game’s `rank_basis` is `score`. `guesses` is the solve count when `rank_basis` is `guesses`. An unsolved Wordle stores neither number and `solved` is false. It still appears on a group board, as X/6 on a single day and inside the games-played count on a longer range. An unsolved Redactle stores its guess count, time, and hints.
- **Columns**:
  - score_id (SERIAL PRIMARY KEY)
  - user_id (INTEGER NOT NULL)
  - game_id (INTEGER NOT NULL)
  - puzzle_number (INTEGER NOT NULL) — Map Tap counts calendar days since 21 June 2024
  - raw_paste (TEXT NOT NULL)
  - snippet (TEXT NOT NULL) — the share grid shown on Home
  - image_url (TEXT) — picture from `POST /api/uploads`. Null when the score has none
  - caption (TEXT) — optional note on the post, trimmed to 1–280 characters. Null when the score has none
  - score (NUMERIC(12, 2)) — null for guess games. Whole numbers for the points games. Fermi stores the printed multiple, such as 27.6 or 1.94.
  - guesses (INTEGER) — 1–6 when a Wordle is solved; 1–5 when a Blird is solved; 1–4 when a Glyph is solved; the open count for Redactle, including a give-up; null for score games and unsolved Wordle, Blird, or Glyph
  - solved (BOOLEAN NOT NULL DEFAULT TRUE)
  - duration_seconds (INTEGER) — seconds spent. Null when the share does not report a time.
  - hints (INTEGER) — hints used. Null when the share does not report hints. Redactle sums every hint count on the line. `Hints: none` is 0.
  - category (TEXT NOT NULL DEFAULT '') — empty. Older Songless rows may still name one genre until `050_songless_genres.sql` folds them.
  - genres (JSONB NOT NULL DEFAULT `[]`) — Songless only. Each item is `{ category, score, snippet, solved }` for `top-hits`, `pop`, `rock`, `hip-hop`, or `edm`. The board still filters with `?category=`. The row’s `score` stays the first genre filed.
  - source (VARCHAR(253) NOT NULL DEFAULT 'daily_score') — `daily_score` when the paste was filed on The Daily Score, including guest import. A partner post stores the requesting site host, such as `factoroid.io` or `localhost:4173`. If that host is missing, the partner `client_id` is stored.
  - played_on (DATE NOT NULL) — the day the puzzle was posted. Krillion #1 is 16 July 2026. Map Tap #0 is 21 June 2024. Wordle’s share number is days since 19 June 2021, so Wordle 1927 is 28 September 2026. Size It Up #1 is 10 August 2026, so #100 is 17 November 2026. A Magnitudle Size It Up card uses the printed date, and that date as YYYYMMDD is the puzzle number. Redactle #1 is 7 April 2022. Time Guesser #1 is 1 June 2023, so #1258 is 9 November 2026. Semantle #1 is 29 January 2022. Farflung #1 is 5 October 2026, so #44 is 17 November 2026. Eraly #1 is 16 October 2026, so #33 is 17 November 2026. Fermi #1 is 27 July 2026, so #115 is 18 November 2026. Hivemind #1 is 27 October 2026, so #24 is 19 November 2026. Noillirk daily #1 is 27 September 2026, so #54 is 19 November 2026. Classic and Endless Noillirk climbs are not filed. World Warp and Blird have no shared puzzle number and use the upload date the same way. MedRare #1 is 28 October 2026, so #28 is 24 November 2026. Krillion (NYC) #1 is 2 December 2026, so #3 is 4 December 2026. Songless #1 is 29 August 2025, so #464 is 5 December 2026. Closest To The Pin uses the printed month and day. The puzzle number is that date as YYYYMMDD. Dec 14 filed on 14 December 2026 is 20261214. Scorillion keeps the printed puzzle number and files on the upload day. Deep Sleeper #1 is 15 November 2026, so #35 is 19 December 2026, and the day resets at midnight Eastern. Glyph #1 is 1 January 2026, so #270 is 27 September 2026, and the printed UTC date is the puzzle day. A Size It Up card that is the title, then `#N`, then `Score:` uses that puzzle number. #100 is 17 November 2026. A Size It Up card that prints `Size It Up #137` on the first line, then `Score:`, uses that puzzle number. #137 is 24 December 2026. Travle #1 is 15 December 2022, so #1470 is 23 December 2026. Globle uses the printed date, and the puzzle number is that date as YYYYMMDD. Flagle #1 is 22 February 2022, so #1772 is 29 December 2026. PaintSwirl #1 is 27 November 2026, so #33 is 29 December 2026. CineNerdle #1 is 3 November 2022, so #1520 is 31 December 2026. Factoroid uses the printed weekday, month, and day. The puzzle number is that date as YYYYMMDD. Sunday, December 27 filed on 27 December 2026 is 20261227. Not the upload day for numbered puzzles.
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
  - updated_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - scores_user_game_puzzle_category_uidx — unique (user_id, game_id, puzzle_number, category). Songless uses an empty category, so one row per puzzle.
  - scores_user_created_idx — profile archive, newest first for one player
  - scores_game_puzzle_idx — Wordle board for one puzzle
  - scores_game_updated_idx — daily board by log time
  - scores_created_idx — home feed, newest first
- **Checks**:
  - `scores_puzzle_number_check` requires `puzzle_number >= 0`
  - `scores_score_check` requires a null or non-negative score
  - `scores_guesses_check` requires null or 1–9999
  - `scores_duration_check` requires null or a non-negative count of seconds
  - `scores_hints_check` requires null or a non-negative count
  - `scores_category_check` allows `''`, `top-hits`, `pop`, `rock`, `hip-hop`, or `edm`
  - `scores_genres_check` requires `genres` to be a JSON array
  - `scores_caption_check` requires null, or a trimmed caption of 1–280 characters
  - `scores_source_check` requires `source` to match `^[a-z0-9._:-]{1,253}$`
  - `scores_value_check` allows a score, a solved guess count, an unsolved row with both null, or an unsolved row that still has a guess count
- **Foreign Keys**:
  - user_id → users(user_id)
  - game_id → games(game_id)
- **Triggers**: `scores_set_updated_at` via `set_scores_updated_at()`. `updated_at` changes when a gameplay column changes. A caption-only or picture-only update keeps the previous stamp, so editing a caption does not count as filing today.
- **Last Modified**: 2026-12-28

### score_publications

- **Purpose**: Groups that received a confirmed result. Confirm replaces the rows for that score. A personal score with no matching group has none.
- **Columns**:
  - score_id (INTEGER NOT NULL)
  - group_id (INTEGER NOT NULL)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - score_publications_pkey — (score_id, group_id)
  - score_publications_group_idx — board lookup by group
- **Checks**: None
- **Foreign Keys**:
  - score_id → scores(score_id) ON DELETE CASCADE
  - group_id → groups(group_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-09-27

### score_likes

- **Purpose**: One like per signed-in reader on a filed score. The home feed counts these rows.
- **Columns**:
  - score_id (INTEGER NOT NULL)
  - user_id (INTEGER NOT NULL)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - score_likes_pkey — (score_id, user_id)
- **Checks**: None
- **Foreign Keys**:
  - score_id → scores(score_id) ON DELETE CASCADE
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-11-18

### score_comments

- **Purpose**: A short note on a filed score. The author can delete it. The post page lists these oldest first. A picture can stand in for the note.
- **Columns**:
  - comment_id (SERIAL PRIMARY KEY)
  - score_id (INTEGER NOT NULL)
  - user_id (INTEGER NOT NULL)
  - body (TEXT NOT NULL) — trimmed length up to 500. Empty only when `image_url` is set
  - image_url (TEXT) — picture from `POST /api/uploads`. Null when the comment has none
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - score_comments_score_created_idx — comments for one score, oldest first
- **Checks**:
  - `score_comments_body_check` requires a trimmed body of 1–500 characters, or an empty body when `image_url` is set
- **Foreign Keys**:
  - score_id → scores(score_id) ON DELETE CASCADE
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-11-18

### comment_likes

- **Purpose**: One like per signed-in reader on a comment.
- **Columns**:
  - comment_id (INTEGER NOT NULL)
  - user_id (INTEGER NOT NULL)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - comment_likes_pkey — (comment_id, user_id)
- **Checks**: None
- **Foreign Keys**:
  - comment_id → score_comments(comment_id) ON DELETE CASCADE
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-17

### comment_reports

- **Purpose**: A signed-in reader flags one comment. One row per reporter per comment. The admin desk lists open rows.
- **Columns**:
  - report_id (SERIAL PRIMARY KEY)
  - comment_id (INTEGER NOT NULL)
  - reporter_id (INTEGER NOT NULL)
  - reason_code (VARCHAR(40) NOT NULL) — a Guideline 1.2 category
  - details (TEXT) — optional note, required and at least 10 characters when `reason_code` is `other`. At most 2000 characters
  - seen (BOOLEAN NOT NULL DEFAULT FALSE) — true after an admin opens the desk
  - hidden (BOOLEAN NOT NULL DEFAULT FALSE) — true after an admin hides the row
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - comment_reports_reporter_uidx — (comment_id, reporter_id)
  - comment_reports_created_idx — newest first
  - comment_reports_open_idx — unseen rows that are not hidden
- **Checks**:
  - `comment_reports_reason_check` allows `spam_scams`, `harassment_bullying`, `hate_discrimination`, `violence_threats`, `sexual_explicit`, `self_harm_dangerous`, `child_safety`, `illegal_goods`, `ip_impersonation`, `age_rating`, or `other`
  - `comment_reports_details_check` allows null or a note of at most 2000 characters
- **Foreign Keys**:
  - comment_id → score_comments(comment_id) ON DELETE CASCADE
  - reporter_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-17

### game_requests

- **Purpose**: A signed-in reader asks for a daily game the parsers do not recognize yet.
- **Columns**:
  - request_id (SERIAL PRIMARY KEY)
  - user_id (INTEGER NOT NULL)
  - game_name (VARCHAR(80) NOT NULL)
  - note (TEXT)
  - seen (BOOLEAN NOT NULL DEFAULT FALSE) — false until an admin opens the request desk
  - hidden (BOOLEAN NOT NULL DEFAULT FALSE) — true after an admin hides the row
  - reply (TEXT) — the admin’s note to the filer
  - replied_at (TIMESTAMPTZ)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - game_requests_user_idx — requests by reader
- **Checks**: None
- **Foreign Keys**:
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-06

### parlors

- **Purpose**: One parlor per group, created in the same transaction as the group.
- **Columns**:
  - parlor_id (SERIAL PRIMARY KEY)
  - group_id (INTEGER NOT NULL UNIQUE)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - parlors_group_id_key — one parlor per group
- **Checks**: None
- **Foreign Keys**:
  - group_id → groups(group_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-09-28

### parlor_messages

- **Purpose**: Text messages in one group and one game. Members only, and only after that member posts that game today. A `standings` row is the rankings note posted once when every current member has filed that game on the group's puzzle today. History is paged by `message_id`.
- **Columns**:
  - message_id (SERIAL PRIMARY KEY)
  - parlor_id (INTEGER NOT NULL)
  - game_id (INTEGER NOT NULL)
  - user_id (INTEGER NOT NULL) — the member whose post completed the board, including on a standings note
  - body (TEXT NOT NULL) — 1 to 2000 characters
  - kind (TEXT NOT NULL DEFAULT 'chat') — `chat` or `standings`
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - parlor_messages_game_idx — (parlor_id, game_id, message_id DESC)
- **Checks**: `parlor_messages_body_check` requires `char_length(body)` between 1 and 2000. `parlor_messages_kind_check` allows `chat` or `standings`
- **Foreign Keys**:
  - parlor_id → parlors(parlor_id) ON DELETE CASCADE
  - game_id → games(game_id)
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-11-04

### parlor_reactions

- **Purpose**: One reaction per member per parlor message. The same kind again removes it.
- **Columns**:
  - message_id (INTEGER NOT NULL)
  - user_id (INTEGER NOT NULL)
  - kind (VARCHAR(16) NOT NULL) — `heart`, `up`, `down`, `haha`, `exclaim`, or `question`
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - parlor_reactions_pkey — (message_id, user_id)
  - parlor_reactions_message_idx — reactions on one message
- **Checks**: `parlor_reactions_kind_check`
- **Foreign Keys**:
  - message_id → parlor_messages(message_id) ON DELETE CASCADE
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-09-28

### parlor_reads

- **Purpose**: How far a member has read one group-and-game conversation. Unread messages are later than `last_read_message_id` and from someone else.
- **Columns**:
  - user_id (INTEGER NOT NULL)
  - group_id (INTEGER NOT NULL)
  - game_id (INTEGER NOT NULL)
  - last_read_message_id (INTEGER NOT NULL DEFAULT 0)
  - updated_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - parlor_reads_pkey — (user_id, group_id, game_id)
- **Checks**: None
- **Foreign Keys**:
  - user_id → users(user_id) ON DELETE CASCADE
  - group_id → groups(group_id) ON DELETE CASCADE
  - game_id → games(game_id)
- **Triggers**: `parlor_reads_set_updated_at` via `set_updated_at()`
- **Last Modified**: 2026-09-28

### device_tokens

- **Purpose**: One row per signed-in device. `token` is the APNs device token. `fcm_token` is the Firebase registration token used to send. Register both after sign-in. Delete that APNs token on sign-out. Do not copy this table from `prod` into `qa` — the same FCM tokens in both schemas double-deliver when QA sends a push.
- **Columns**:
  - device_token_id (SERIAL PRIMARY KEY)
  - user_id (INTEGER NOT NULL)
  - token (TEXT NOT NULL UNIQUE) — APNs device token
  - fcm_token (TEXT NOT NULL UNIQUE) — FCM registration token
  - platform (VARCHAR(16) NOT NULL) — `ios`, `android`, or `web`
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
  - updated_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - device_tokens_token_key — unique APNs token
  - device_tokens_fcm_token_key — unique FCM token
  - device_tokens_user_idx — tokens for one reader
- **Checks**: `device_tokens_platform_check` allows `ios`, `android`, or `web`
- **Foreign Keys**:
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: `device_tokens_set_updated_at` via `set_updated_at()`
- **Last Modified**: 2026-12-04

### friendships

- **Purpose**: A friend request between two accounts. The global board can be limited to the caller and accepted friends. A pending request in the other direction is accepted. A declined pair can be requested again. Deleting the row cancels a request or ends a friendship.
- **Columns**:
  - friendship_id (SERIAL PRIMARY KEY)
  - requester_id (INTEGER NOT NULL)
  - addressee_id (INTEGER NOT NULL)
  - status (VARCHAR(16) NOT NULL DEFAULT 'pending') — `pending`, `accepted`, or `declined`
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
  - updated_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - friendships_pair_uidx — unique (requester_id, addressee_id)
  - friendships_addressee_idx — incoming requests
  - friendships_requester_idx — outgoing requests
- **Checks**:
  - `friendships_distinct` requires two different accounts
  - `friendships_status_check` allows `pending`, `accepted`, or `declined`
- **Foreign Keys**:
  - requester_id → users(user_id) ON DELETE CASCADE
  - addressee_id → users(user_id) ON DELETE CASCADE
- **Triggers**: `friendships_set_updated_at` via `set_updated_at()`
- **Last Modified**: 2026-11-16

### user_blocks

- **Purpose**: A block between two accounts. The blocker’s Global and Friends feeds omit the other reader’s posts, and that reader’s feeds omit the blocker’s posts. The blocked reader cannot comment on the blocker’s posts.
- **Columns**:
  - blocker_id (INTEGER NOT NULL)
  - blocked_id (INTEGER NOT NULL)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - user_blocks_pkey — (blocker_id, blocked_id)
  - user_blocks_blocked_idx — blocks that name one reader
- **Checks**: `user_blocks_distinct` requires two different accounts
- **Foreign Keys**:
  - blocker_id → users(user_id) ON DELETE CASCADE
  - blocked_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-17

### user_games

- **Purpose**: Games a reader has chosen to play. A missing row stays on, so the catalog stays visible until they turn a game off. Home, the Board filter, the reader’s own stats, and the story use this list.
- **Columns**:
  - user_id (INTEGER NOT NULL)
  - game_id (INTEGER NOT NULL)
  - enabled (BOOLEAN NOT NULL DEFAULT TRUE)
  - sort_order (INTEGER) — the reader’s order. Null keeps the catalog order
- **Indexes**:
  - user_games_pkey — (user_id, game_id)
  - user_games_user_idx — a reader’s selection
- **Checks**: None
- **Foreign Keys**:
  - user_id → users(user_id) ON DELETE CASCADE
  - game_id → games(game_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-11-19

### notifications

- **Purpose**: A like, a comment, a comment like, a comment flag, a mention, a friend request, or a friend accept addressed to one account. Opening Notifications marks the rows read. Like rows for the same score are grouped in the list API. A comment flag is addressed to each admin.
- **Columns**:
  - notification_id (SERIAL PRIMARY KEY)
  - user_id (INTEGER NOT NULL) — the reader who receives it
  - actor_id (INTEGER) — the reader who liked, commented, mentioned, requested, or accepted
  - kind (VARCHAR(32) NOT NULL) — `like`, `comment`, `comment_like`, `comment_flag`, `friend_request`, `mention`, `friend_accept`, `game_request`, `feature_request`, `bug_report`, `developer_support`, `game_request_reply`, `feature_request_reply`, `bug_report_reply`, `developer_support_reply`, or `top_story`
  - score_id (INTEGER) — the score for a like, a comment, or a mention
  - friendship_id (INTEGER) — the request
  - comment_id (INTEGER) — the comment for a mention or a comment like
  - body (TEXT) — the admin reply on a request notice
  - read_at (TIMESTAMPTZ) — null until the list is opened
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - notifications_user_created_idx — a reader’s list, newest first
  - notifications_unread_idx — unread rows for one reader
- **Checks**: `notifications_kind_check` allows `like`, `comment`, `comment_like`, `comment_flag`, `friend_request`, `mention`, `friend_accept`, `game_request`, `feature_request`, `bug_report`, `developer_support`, `game_request_reply`, `feature_request_reply`, `bug_report_reply`, `developer_support_reply`, or `top_story`
- **Foreign Keys**:
  - user_id → users(user_id) ON DELETE CASCADE
  - actor_id → users(user_id) ON DELETE SET NULL
  - score_id → scores(score_id) ON DELETE CASCADE
  - friendship_id → friendships(friendship_id) ON DELETE CASCADE
  - comment_id → score_comments(comment_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-27

### comment_mentions

- **Purpose**: Accepted friends tagged with `@handle` in a comment. Used for cleanup when a comment is deleted and for audit of who was notified.
- **Columns**:
  - comment_id (INTEGER NOT NULL) — the comment
  - mentioned_user_id (INTEGER NOT NULL) — the friend who was tagged
- **Indexes**:
  - PRIMARY KEY (comment_id, mentioned_user_id)
  - comment_mentions_user_idx — mentions of one reader
- **Checks**: None
- **Foreign Keys**:
  - comment_id → score_comments(comment_id) ON DELETE CASCADE
  - mentioned_user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-01

### score_mentions

- **Purpose**: Accepted friends tagged with `@handle` in a score caption. Used so a later edit notifies only a friend who was not already tagged, and so deleting the score drops the tags.
- **Columns**:
  - score_id (INTEGER NOT NULL) — the score
  - mentioned_user_id (INTEGER NOT NULL) — the friend who was tagged
- **Indexes**:
  - PRIMARY KEY (score_id, mentioned_user_id)
  - score_mentions_user_idx — mentions of one reader
- **Checks**: None
- **Foreign Keys**:
  - score_id → scores(score_id) ON DELETE CASCADE
  - mentioned_user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-14

### user_trophies

- **Purpose**: Permanent trophy awards for a signed-in reader. Global trophies (`first_filing`, `daily_sweep`, `filed_1`, `filed_10`, `filed_100`, `filed_250`, `filed_1000`) use `game_id` null and `played_on` null. Seven Straight (`week_streak_7`) is one row per reader per Monday week, with `game_id` null and `played_on` set to that Monday; `source_score_id` is the post that filed the seventh day. Day-game metals (`day_games_bronze`, `day_games_silver`, `day_games_gold`) are one row per reader per local filing day, with `game_id` null and `played_on` set. Per-game volume (`game_filed_*`) sets `game_id` and leaves `played_on` null. New High is per game and metal. Podium is one place per reader per game per day (`played_on`); same-day posts demote or clear that day’s row. Case listings aggregate podium rows, day-game rows, and Seven Straight rows into one win count. Repeatable non-podium awards refresh `awarded_at` / `source_score_id` and increment `award_count`.
- **Columns**:
  - user_id (INTEGER NOT NULL)
  - trophy_id (VARCHAR(32) NOT NULL)
  - awarded_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
  - source_score_id (INTEGER) — the score that earned or last refreshed the trophy
  - award_count (INTEGER NOT NULL DEFAULT 1) — how many times this trophy was won (1 per podium day or five-game day)
  - game_id (INTEGER) — catalog game for New High / Podium; null for global trophies
  - played_on (DATE) — podium day, the local filing day for a day-game metal, or the Monday of a Seven Straight week; null for other trophies
- **Indexes**:
  - user_trophies_user_trophy_game_uidx — unique (user_id, trophy_id, COALESCE(game_id, 0)) for trophies other than podium, day-game metals, and Seven Straight
  - user_trophies_podium_day_uidx — unique (user_id, game_id, played_on) for podium
  - user_trophies_day_games_uidx — unique (user_id, trophy_id, played_on) for day-game metals
  - user_trophies_week_streak_uidx — unique (user_id, trophy_id, played_on) for Seven Straight
  - user_trophies_user_awarded_idx — a reader’s case, newest first
  - user_trophies_score_idx — trophies earned on one score
  - user_trophies_game_idx — awards for one game
- **Checks**: trophy id allow-list; game scope matches global vs per-game ids; podium requires `played_on` and `game_id`; day-game metals and Seven Straight require `played_on` and a null `game_id`; `award_count >= 1`
- **Foreign Keys**:
  - user_id → users(user_id) ON DELETE CASCADE
  - source_score_id → scores(score_id) ON DELETE SET NULL
  - game_id → games(game_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-07

### oauth_clients

- **Purpose**: Partner registry for Sign in with The Daily Score. A developer creates a live `client_id` and a one-time `client_secret` on the developers site. Only the secret hash is stored. The seeded Factoroid row stays approved and has no secret.
- **Columns**:
  - client_id (VARCHAR(64) PRIMARY KEY)
  - name (VARCHAR(80) NOT NULL)
  - game_slug (VARCHAR(32)) — catalog slug bound on review; null until then
  - redirect_uris (TEXT[] NOT NULL) — exact allow-list, up to 10
  - allowed_origins (TEXT[] NOT NULL) — CORS origins for partner token and API routes, up to 10
  - owner_user_id (INTEGER) — developer who created the app; null on the seeded Factoroid row
  - requested_game_name (VARCHAR(80)) — game name filed with the app
  - review_status (VARCHAR(16) NOT NULL DEFAULT 'approved') — `pending`, `approved`, or `rejected`
  - review_note (TEXT) — admin message when the app is Not Approved
  - client_secret_hash (VARCHAR(64)) — SHA-256 of the current client secret; null on Factoroid
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - PRIMARY KEY (client_id)
  - oauth_clients_owner_idx — apps for one developer
  - oauth_clients_review_idx — pending review list
- **Checks**:
  - oauth_clients_review_status_check — `pending`, `approved`, or `rejected`
- **Foreign Keys**:
  - game_slug → games(slug)
  - owner_user_id → users(user_id) ON DELETE SET NULL
- **Triggers**: None
- **Last Modified**: 2026-12-28

### oauth_grants

- **Purpose**: One active grant per reader and partner. Disconnect, suspend, and account deletion revoke it.
- **Columns**:
  - grant_id (SERIAL PRIMARY KEY)
  - user_id (INTEGER NOT NULL)
  - client_id (VARCHAR(64) NOT NULL)
  - scope (TEXT NOT NULL)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
  - revoked_at (TIMESTAMPTZ)
- **Indexes**:
  - oauth_grants_active_uidx — unique (user_id, client_id) WHERE revoked_at IS NULL
  - oauth_grants_user_idx — grants for one reader
- **Checks**: None
- **Foreign Keys**:
  - user_id → users(user_id) ON DELETE CASCADE
  - client_id → oauth_clients(client_id)
- **Triggers**: None
- **Last Modified**: 2026-12-27

### oauth_authorization_codes

- **Purpose**: One-time PKCE authorization codes. Only the SHA-256 hash is stored. TTL is 60 seconds.
- **Columns**:
  - code_hash (VARCHAR(64) PRIMARY KEY)
  - client_id (VARCHAR(64) NOT NULL)
  - user_id (INTEGER NOT NULL)
  - grant_id (INTEGER NOT NULL)
  - redirect_uri (TEXT NOT NULL)
  - scope (TEXT NOT NULL)
  - code_challenge (TEXT NOT NULL)
  - expires_at (TIMESTAMPTZ NOT NULL)
  - consumed_at (TIMESTAMPTZ)
- **Indexes**:
  - PRIMARY KEY (code_hash)
  - oauth_authorization_codes_user_idx — codes for one reader
- **Checks**: None
- **Foreign Keys**:
  - client_id → oauth_clients(client_id)
  - user_id → users(user_id) ON DELETE CASCADE
  - grant_id → oauth_grants(grant_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-27

### oauth_tokens

- **Purpose**: Opaque partner access and refresh tokens. Only the SHA-256 hash is stored. Access lasts 1 hour. Refresh lasts 30 days and rotates.
- **Columns**:
  - token_hash (VARCHAR(64) PRIMARY KEY)
  - grant_id (INTEGER NOT NULL)
  - kind (VARCHAR(16) NOT NULL) — `access` or `refresh`
  - expires_at (TIMESTAMPTZ NOT NULL)
  - revoked_at (TIMESTAMPTZ)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - PRIMARY KEY (token_hash)
  - oauth_tokens_grant_idx — tokens for one grant
- **Checks**: kind is `access` or `refresh`
- **Foreign Keys**:
  - grant_id → oauth_grants(grant_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-27

### tiktok_posts

- **Purpose**: Recent `@thedailyscore.site` TikTok videos discovered for News. A post whose `posted_at` is within the last 24 hours is a Regular Story.
- **Columns**:
  - video_id (VARCHAR(32) PRIMARY KEY)
  - url (TEXT NOT NULL)
  - title (VARCHAR(280) NOT NULL DEFAULT '')
  - posted_at (TIMESTAMPTZ NOT NULL)
  - fetched_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - PRIMARY KEY (video_id)
  - tiktok_posts_posted_at_idx — recent posts
- **Checks**: None
- **Foreign Keys**: None
- **Triggers**: None
- **Last Modified**: 2026-12-30

### bug_reports

- **Purpose**: An error a reader sent from an unrecognized paste. Admins read them with game requests.
- **Columns**:
  - bug_report_id (SERIAL PRIMARY KEY)
  - user_id (INTEGER NOT NULL)
  - message (TEXT NOT NULL) — the error
  - detail (TEXT) — the paste
  - seen (BOOLEAN NOT NULL DEFAULT FALSE)
  - hidden (BOOLEAN NOT NULL DEFAULT FALSE) — true after an admin hides the row
  - reply (TEXT) — the admin’s note to the filer
  - replied_at (TIMESTAMPTZ)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - bug_reports_user_idx — reports from one reader
- **Checks**: None
- **Foreign Keys**:
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-06

### feature_requests

- **Purpose**: A signed-in reader asks for a product change from Support. Admins read them with game requests and bug reports.
- **Columns**:
  - feature_request_id (SERIAL PRIMARY KEY)
  - user_id (INTEGER NOT NULL)
  - body (TEXT NOT NULL) — trimmed length up to 500
  - seen (BOOLEAN NOT NULL DEFAULT FALSE) — false until an admin opens the request desk
  - hidden (BOOLEAN NOT NULL DEFAULT FALSE) — true after an admin hides the row
  - reply (TEXT) — the admin’s note to the filer
  - replied_at (TIMESTAMPTZ)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - feature_requests_user_idx — requests by reader
- **Checks**: None
- **Foreign Keys**:
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-06

### developer_support_requests

- **Purpose**: A signed-in developer opens a support conversation from the developers site. Admins continue that conversation on the Admin desk.
- **Columns**:
  - support_request_id (SERIAL PRIMARY KEY)
  - user_id (INTEGER NOT NULL)
  - subject (TEXT NOT NULL) — conversation name, trimmed length up to 80
  - body (TEXT NOT NULL) — opening message, trimmed length up to 500
  - seen (BOOLEAN NOT NULL DEFAULT FALSE)
  - hidden (BOOLEAN NOT NULL DEFAULT FALSE)
  - reply (TEXT) — latest admin message
  - replied_at (TIMESTAMPTZ)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - developer_support_requests_user_idx — requests by developer
- **Checks**: None
- **Foreign Keys**:
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-27

### developer_support_messages

- **Purpose**: One message in a developer support conversation. The developer and an admin can both keep writing.
- **Columns**:
  - message_id (SERIAL PRIMARY KEY)
  - support_request_id (INTEGER NOT NULL)
  - author_user_id (INTEGER NOT NULL)
  - body (TEXT NOT NULL) — trimmed length up to 500
  - from_admin (BOOLEAN NOT NULL DEFAULT FALSE) — true when the message was posted from the Admin desk
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - PRIMARY KEY (message_id)
  - developer_support_messages_request_idx — messages for one conversation, oldest first
- **Checks**: None
- **Foreign Keys**:
  - support_request_id → developer_support_requests(support_request_id) ON DELETE CASCADE
  - author_user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-27

### session

Created by `connect-pg-simple` when the pool is healthy (`createTableIfMissing`). Stores Express sessions.

### product_updates

- **Purpose**: One Regular Story filed after a successful production deploy. The card reads Daily Score Update: and the posted date. The body is the commit subjects since the last recorded SHA, shown as Release Notes. An admin can replace that body with plain lines or a formatted notes document.
- **Columns**:
  - update_id (SERIAL PRIMARY KEY)
  - headline (VARCHAR(280) NOT NULL)
  - body (TEXT NOT NULL)
  - git_from (VARCHAR(64))
  - git_to (VARCHAR(64) NOT NULL)
  - posted_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - product_updates_posted_at_idx — recent updates
- **Checks**: None
- **Foreign Keys**: None
- **Triggers**: None
- **Last Modified**: 2026-12-31

### news_stories

- **Purpose**: A news story that has no score, so likes and comments have a parent row. `story_key` is the computed news id (`tiktok:…`, `game:…`, `update:…`).
- **Columns**:
  - story_key (VARCHAR(80) PRIMARY KEY)
  - kind (VARCHAR(32) NOT NULL)
  - headline (VARCHAR(280) NOT NULL)
  - href (TEXT)
  - score_id (INTEGER) — unused for these rows
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**: PRIMARY KEY (`story_key`)
- **Checks**: None
- **Foreign Keys**:
  - score_id → scores(score_id) ON DELETE SET NULL
- **Triggers**: None
- **Last Modified**: 2026-12-31

### news_likes

- **Purpose**: One like per reader per news story that has no score.
- **Columns**:
  - story_key (VARCHAR(80) NOT NULL)
  - user_id (INTEGER NOT NULL)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**: PRIMARY KEY (`story_key`, `user_id`)
- **Checks**: None
- **Foreign Keys**:
  - story_key → news_stories(story_key) ON DELETE CASCADE
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-31

### news_comments

- **Purpose**: A short note on a news story that has no score.
- **Columns**:
  - comment_id (SERIAL PRIMARY KEY)
  - story_key (VARCHAR(80) NOT NULL)
  - user_id (INTEGER NOT NULL)
  - body (TEXT NOT NULL)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**:
  - news_comments_story_created_idx — comments on one story, oldest first
- **Checks**: body is 1 to 500 characters after trim
- **Foreign Keys**:
  - story_key → news_stories(story_key) ON DELETE CASCADE
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-31

### news_comment_likes

- **Purpose**: One like per reader per news comment.
- **Columns**:
  - comment_id (INTEGER NOT NULL)
  - user_id (INTEGER NOT NULL)
  - created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**: PRIMARY KEY (`comment_id`, `user_id`)
- **Checks**: None
- **Foreign Keys**:
  - comment_id → news_comments(comment_id) ON DELETE CASCADE
  - user_id → users(user_id) ON DELETE CASCADE
- **Triggers**: None
- **Last Modified**: 2026-12-31

### news_top_notices

- **Purpose**: Deduplicates the site-wide notice for a global Top Story id.
- **Columns**:
  - story_id (VARCHAR(80) PRIMARY KEY)
  - notified_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())
- **Indexes**: PRIMARY KEY (`story_id`)
- **Checks**: None
- **Foreign Keys**: None
- **Triggers**: None
- **Last Modified**: 2026-12-31

## Functions

### set_updated_at()

- **Purpose**: Sets `updated_at` to `NOW()` before a row update
- **Returns**: TRIGGER
- **Last Modified**: 2026-09-27

## Migrations

### 075_news_engagement_alerts_and_updates.sql

- Added per-type notification flags on `users`
- Created `product_updates`, `news_stories`, `news_likes`, `news_comments`, `news_comment_likes`, and `news_top_notices`
- Extended `notifications_kind_check` with `top_story`
- Set `privacy_accepted_version` to null so the next sign-in accepts the Privacy Policy dated December 31, 2026
- **Last Modified**: 2026-12-31

### 072_factoroid_inactive.sql

- Set Factoroid inactive so old scores still open and new pastes stay unrecognized
- **Last Modified**: 2026-12-28

### 071_oauth_client_secret.sql

- Added `oauth_clients.client_secret_hash` for developer-created partner apps
- **Last Modified**: 2026-12-28

### 069_developer_support_subject.sql

- Added required `developer_support_requests.subject` and backfilled existing rows from the opening message
- **Last Modified**: 2026-12-27

### 068_developer_support_from_admin.sql

- Added `developer_support_messages.from_admin` so Admin desk replies stay marked as admin
- **Last Modified**: 2026-12-27

### 067_developer_origins_and_support_threads.sql

- Replaced `oauth_clients.allowed_origin` with `allowed_origins`
- Created `developer_support_messages` and copied existing support bodies and replies into that table
- **Last Modified**: 2026-12-27

### 066_developer_support_and_review.sql

- Created `developer_support_requests`
- Added `oauth_clients.review_note` and `rejected` review status
- Added `developer_support` and `developer_support_reply` notification kinds
- **Last Modified**: 2026-12-27

### 065_developer_oauth_clients.sql

- Made `oauth_clients.game_slug` nullable until review binds a catalog game
- Added `owner_user_id`, `requested_game_name`, and `review_status`
- Kept Factoroid approved
- **Last Modified**: 2026-12-27

### 064_clear_policy_acceptance.sql

- Set `tos_accepted_version` and `privacy_accepted_version` to null on every account so the next sign-in accepts the Terms and Privacy Policy dated December 27, 2026
- **Last Modified**: 2026-12-27

### 076_cinenerdle.sql

- Added CineNerdle to `games` as a daily score board. Swaps used win, and the lower count wins. #1 is 3 November 2022
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-12-31

### 074_news_games_and_tiktok.sql

- Added `created_at` on `games`. Existing catalog rows were backfilled to 2020-01-01 so they do not announce on migrate day
- Created `tiktok_posts` for discovered `@thedailyscore.site` videos
- **Last Modified**: 2026-12-30

### 073_globle_flagle_paintswirl.sql

- Added Globle to `games` as a daily guesses board with no cap. Fewer guesses win. The printed date is the puzzle day. First listed day is 26 January 2022
- Added Flagle to `games` as a daily guesses board with `guess_cap` 6. Fewer guesses win. #1 is 22 February 2022
- Added PaintSwirl to `games` as a daily score board. Higher total out of 300 wins. #1 is 27 November 2026
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-12-29

### 063_oauth_partners.sql

- Created `oauth_clients`, `oauth_grants`, `oauth_authorization_codes`, and `oauth_tokens`
- Seeded Factoroid as client `factoroid` with origin `https://factoroid.io` and redirect `https://factoroid.io/oauth/callback`
- **Last Modified**: 2026-12-27

### 062_factoroid.sql

- Added Factoroid to `games`. It is a daily score board, and the higher total out of 1000 wins. The printed date as YYYYMMDD is the puzzle number. First listed day is 16 December 2026
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-12-27

### 061_request_replies.sql

- Added `reply` and `replied_at` on `game_requests`, `feature_requests`, and `bug_reports`
- Added `body` on `notifications`
- Extended `notifications_kind_check` with `game_request_reply`, `feature_request_reply`, and `bug_report_reply`
- **Last Modified**: 2026-12-24

### 060_travle.sql

- Added Travle to `games`. It is a daily score board, and lower extra guesses win. #1 is 15 December 2022
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-12-24

### 059_game_active.sql

- Added `active` on `games`. Default true
- Set Hivemind inactive so old scores still open and new pastes stay unrecognized
- **Last Modified**: 2026-12-24

### 058_deep_sleeper_and_glyph.sql

- Added Deep Sleeper to `games` as a daily score board. Higher points win. #1 is 15 November 2026
- Added Glyph to `games` as a daily guesses board with `guess_cap` 4. Fewer guesses win. #1 is 1 January 2026
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-12-19

### 057_user_blocks.sql

- Created `user_blocks`
- **Last Modified**: 2026-12-17

### 056_clear_policy_acceptance.sql

- Set `tos_accepted_version` and `privacy_accepted_version` to null on every account so the next sign-in accepts the Terms and Privacy Policy dated December 17, 2026
- **Last Modified**: 2026-12-17

### 055_comment_likes_and_reports.sql

- Created `comment_likes` and `comment_reports`
- Extended `notifications_kind_check` with `comment_like` and `comment_flag`
- **Last Modified**: 2026-12-17

### 054_scorillion.sql

- Added Scorillion to `games` as a daily score board. Higher printed points win. The share keeps its puzzle number and files on the upload day
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-12-15

### 053_closest_to_the_pin.sql

- Added Closest To The Pin to `games` as a daily score board. Higher total out of 300 wins. The printed month and day is the puzzle day
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-12-14

### 052_score_mentions.sql

- Created `score_mentions` for friends tagged in a score caption
- `scores_set_updated_at` now uses `set_scores_updated_at()`. Caption-only and picture-only updates keep `updated_at`
- **Last Modified**: 2026-12-14

### 047_request_hidden.sql

- Added `hidden` on `game_requests`, `feature_requests`, and `bug_reports`
- Widened `notifications.kind` and allowed `game_request`, `feature_request`, and `bug_report`
- **Last Modified**: 2026-12-06

### 046_day_and_volume_trophies.sql

- Replaced `polyglot_5` with day-game metals and added one-shot volume trophies
- **Last Modified**: 2026-12-06

### 045_polyglot_day.sql

- `polyglot_5` is the fifth score of a puzzle day. Replaced the one-shot lifetime rows with one row per reader per day, sourced from that fifth post
- **Last Modified**: 2026-12-05

### 044_feature_requests.sql

- Created `feature_requests`
- **Last Modified**: 2026-12-05

### 050_songless_genres.sql

- Added `scores.genres` and folded extra Songless genre rows into the earliest score for that puzzle
- Moved likes, comments, publications, notifications, and trophy sources onto that score
- Added `scores_user_created_idx`
- **Last Modified**: 2026-12-08

### 043_songless_category.sql

- Collapsed any Songless genre catalog rows into one `songless` game
- Ensured `scores.category` and the unique index on `(user_id, game_id, puzzle_number, category)`
- **Last Modified**: 2026-12-05

### 042_songless.sql

- Added Songless to `games` as one daily score board; lower seconds wins. Give-up stores 16. #1 is 29 August 2025
- Added `scores.category` and unique `(user_id, game_id, puzzle_number, category)` so Top Hits / Pop / Rock / Hip Hop / EDM share one slug
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-12-05

### 001_users.sql

- Created `users` and the `set_updated_at` trigger
- **Last Modified**: 2026-09-27

### 002_groups.sql

- Created `games`, `groups`, `group_members`, and `group_games`
- **Last Modified**: 2026-09-27

### 003_game_catalog.sql

- Narrowed `games` to Map Tap, Krillion, Size it Up, and Wordle
- Added `rank_basis`, `board`, `min_entries`, and `resets_at`
- **Last Modified**: 2026-09-27

### 004_scores.sql

- Created `scores` and `score_publications`
- **Last Modified**: 2026-09-27

### 005_profile.sql

- Added `portrait_url`, `dispatch_mode`, `remind_daily`, `alert_crown`, and `alert_new_member` on `users`
- **Last Modified**: 2026-09-27

### 006_game_requests.sql

- Created `game_requests`
- **Last Modified**: 2026-09-27

### 013_device_fcm_token.sql

- Added `fcm_token` on `device_tokens`
- Removed rows that had only an APNs token
- **Last Modified**: 2026-09-30

### 019_night_mode.sql

- Added `night_mode` on `users`. On selects the ink edition
- **Last Modified**: 2026-11-13

### 016_account_notifications.sql

- Added `notifications` on `users`. Off skips every push, including the 8pm reminder
- **Last Modified**: 2026-11-04

### 015_parlor_message_kind.sql

- Added `kind` on `parlor_messages` (`chat` or `standings`)
- **Last Modified**: 2026-11-04

### 018_game_active_on.sql

- Added `active_on` on `group_games`. Enabled rows are backfilled from the last update, in the group timezone
- **Last Modified**: 2026-11-09

### 020_friendships.sql

- Created `friendships` for friend requests
- **Last Modified**: 2026-11-16

### 024_clear_policy_acceptance.sql

- Set `tos_accepted_version` and `privacy_accepted_version` to null on every account so the next sign-in accepts the current Terms and Privacy Policy
- **Last Modified**: 2026-11-16

### 023_admin.sql

- Added `is_admin` on `users` and set it for handle `will`
- Added `seen` on `game_requests`
- **Last Modified**: 2026-11-16

### 026_size_it_up_epoch.sql

- Recomputed `played_on` for numbered Size It Up scores. #1 is 10 August 2026, so #100 is 17 November 2026. A puzzle number stored as YYYYMMDD keeps its printed day
- **Last Modified**: 2026-11-17

### 041_trophy_podium_day.sql

- Added `played_on` on `user_trophies`; podium unique per reader/game/day; cleared podium rows for backfill
- **Last Modified**: 2026-12-04

### 040_trophy_game_metal.sql

- Cleared `user_trophies`, added `game_id`, replaced ids with global + metal New High / Podium awards
- **Last Modified**: 2026-12-04

### 039_trophy_award_count.sql

- Added `award_count` on `user_trophies`
- **Last Modified**: 2026-12-04

### 038_user_trophies.sql

- Created `user_trophies` for permanent milestone awards
- **Last Modified**: 2026-12-04

### 037_friend_accept.sql

- Extended `notifications_kind_check` with `friend_accept` so an accept files an in-app row for the requester
- **Last Modified**: 2026-12-04

### 036_krillion_nyc.sql

- Added Krillion (NYC) to `games`. It is a daily score board, and higher wins. The printed points total is the score. #1 is 2 December 2026
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-12-04

### 035_blird.sql

- Added Blird to `games`. It is a daily guesses board with `guess_cap` 5, and lower wins. No shared puzzle number; files on the upload day. A miss counts as 6 in a longer-range average
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-12-01

### 034_comment_mentions.sql

- Extended `notifications_kind_check` with `mention`
- Added `comment_id` on `notifications`
- Created `comment_mentions`
- **Last Modified**: 2026-12-01

### 033_world_warp_and_medrare.sql

- Added World Warp and MedRare to `games`. Both are daily score boards, and higher wins. World Warp stores maps correct out of five and files on the upload day. MedRare stores the depth total. #1 is 28 October 2026
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-11-24

### 032_reader_desk.sql

- Added `feed_scope` on `users`
- Added `sort_order` on `user_games`
- Created `notifications` and `bug_reports`
- **Last Modified**: 2026-11-19

### 031_noillirk.sql

- Added Noillirk to `games`. It is a daily score board, and higher wins. The score is the printed altitude in metres. Daily #1 is 27 September 2026
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-11-19

### 030_hivemind.sql

- Added Hivemind to `games`. It is a daily score board, and higher wins. The share total out of 1,000 is the score. #1 is 27 October 2026
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-11-19

### 029_fermi.sql

- Changed `scores.score` from integer to `NUMERIC(12, 2)` so a Fermi multiple such as 27.6 can be stored
- Added Fermi to `games`. It is a daily score board, and lower wins. #1 is 27 July 2026
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-11-18

### 025_farflung_and_eraly.sql

- Added Farflung and Eraly to `games`. Both are daily score boards, and higher wins. Farflung #1 is 5 October 2026. Eraly #1 is 16 October 2026
- Added a disabled `group_games` row for each existing group
- **Last Modified**: 2026-11-17

### 022_semantle.sql

- Added Semantle to `games`. Fewer guesses rank higher. A give-up ranks after solves. #1 is 29 January 2022
- **Last Modified**: 2026-11-16

### 021_user_games.sql

- Created `user_games` for the games a reader is playing
- **Last Modified**: 2026-11-16

### 017_time_guesser.sql

- Added Time Guesser to `games` and a disabled `group_games` row for each existing group
- **Last Modified**: 2026-11-09

### 014_redactle.sql

- Added Redactle to `games` and a disabled `group_games` row for each existing group
- Added `guess_cap` on `games`. Wordle is 6
- Added `duration_seconds` and `hints` on `scores`, and allowed an unsolved row to keep its guess count
- **Last Modified**: 2026-11-03

### 012_parlor_games.sql

- Added `game_id` on `parlor_messages` and `parlor_reads`
- Removed messages and read cursors that had no game
- **Last Modified**: 2026-09-28

### 011_reactions_and_alerts.sql

- Added `alert_messages` and `alert_scores` on `group_members`
- Created `parlor_reactions`
- **Last Modified**: 2026-09-28

### 010_parlor_reads.sql

- Created `parlor_reads`
- **Last Modified**: 2026-09-28

### 009_parlor_and_devices.sql

- Created `parlors`, `parlor_messages`, and `device_tokens`
- Backfilled one parlor for each existing group
- **Last Modified**: 2026-09-28
