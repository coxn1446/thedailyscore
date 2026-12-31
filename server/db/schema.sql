-- The Daily Score schema (greenfield).
-- Local:
--   createdb thedailyscore
--   psql -d thedailyscore -f server/db/schema.sql
-- Cloud SQL (qa/prod schemas): set search_path first, then run this file.
-- Existing databases: npm run db:migrate

CREATE TABLE IF NOT EXISTS users (
  user_id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  handle VARCHAR(24) UNIQUE,
  password VARCHAR(255),
  google_id VARCHAR(255),
  apple_id VARCHAR(255),
  display_name VARCHAR(80),
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  portrait_url TEXT,
  dispatch_mode VARCHAR(16) NOT NULL DEFAULT 'preview',
  remind_daily BOOLEAN NOT NULL DEFAULT TRUE,
  alert_crown BOOLEAN NOT NULL DEFAULT TRUE,
  alert_new_member BOOLEAN NOT NULL DEFAULT FALSE,
  notifications BOOLEAN NOT NULL DEFAULT TRUE,
  alert_likes BOOLEAN NOT NULL DEFAULT TRUE,
  alert_comments BOOLEAN NOT NULL DEFAULT TRUE,
  alert_mentions BOOLEAN NOT NULL DEFAULT TRUE,
  alert_friends BOOLEAN NOT NULL DEFAULT TRUE,
  alert_top_story BOOLEAN NOT NULL DEFAULT TRUE,
  night_mode BOOLEAN NOT NULL DEFAULT FALSE,
  feed_scope VARCHAR(16) NOT NULL DEFAULT 'everyone',
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  suspended BOOLEAN NOT NULL DEFAULT FALSE,
  tos_accepted_version VARCHAR(32),
  privacy_accepted_version VARCHAR(32),
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  email_verify_token_hash VARCHAR(64),
  email_verify_expires_at TIMESTAMPTZ,
  password_reset_token_hash VARCHAR(64),
  password_reset_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_handle_format CHECK (
    handle IS NULL OR handle ~ '^[a-z0-9_]{3,24}$'
  ),
  CONSTRAINT users_dispatch_mode_check CHECK (dispatch_mode IN ('preview', 'auto')),
  CONSTRAINT users_feed_scope_check CHECK (feed_scope IN ('everyone', 'friends'))
);

CREATE UNIQUE INDEX IF NOT EXISTS users_google_id_uidx
  ON users (google_id)
  WHERE google_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_apple_id_uidx
  ON users (apple_id)
  WHERE apple_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_email_verify_token_hash_uidx
  ON users (email_verify_token_hash)
  WHERE email_verify_token_hash IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_password_reset_token_hash_uidx
  ON users (password_reset_token_hash)
  WHERE password_reset_token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS users_handle_idx ON users (handle);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_set_updated_at ON users;
CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- A new game is a row here. Rank columns decide the board; parsers key off slug.
-- score + daily + higher: highest score that day wins. Day resets at resets_at.
-- guesses + weekly + lower: average guesses for the week. min_entries must be met.
-- guess_cap limits a solve (Wordle is 6). Null means the guess count is open.
-- resets_at is the time of day in the group's timezone. Default is midnight.

CREATE TABLE IF NOT EXISTS games (
  game_id SERIAL PRIMARY KEY,
  slug VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(40) NOT NULL UNIQUE,
  sort_direction VARCHAR(8) NOT NULL,
  rank_basis VARCHAR(16) NOT NULL,
  board VARCHAR(16) NOT NULL,
  min_entries INTEGER,
  guess_cap INTEGER,
  resets_at TIME NOT NULL DEFAULT '00:00',
  sort_order INTEGER NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT games_sort_direction_check CHECK (sort_direction IN ('lower', 'higher')),
  CONSTRAINT games_rank_basis_check CHECK (rank_basis IN ('score', 'guesses')),
  CONSTRAINT games_board_check CHECK (board IN ('daily', 'weekly')),
  CONSTRAINT games_min_entries_check CHECK (min_entries IS NULL OR min_entries > 0),
  CONSTRAINT games_guess_cap_check CHECK (guess_cap IS NULL OR guess_cap > 0)
);

INSERT INTO games (slug, name, sort_direction, rank_basis, board, min_entries, guess_cap, resets_at, sort_order)
VALUES
  ('map-tap', 'Map Tap', 'higher', 'score', 'daily', NULL, NULL, '00:00', 1),
  ('krillion', 'Krillion', 'higher', 'score', 'daily', NULL, NULL, '00:00', 2),
  ('size-it-up', 'Size it Up', 'higher', 'score', 'daily', NULL, NULL, '00:00', 3),
  ('wordle', 'Wordle', 'lower', 'guesses', 'weekly', 4, 6, '00:00', 4),
  ('redactle', 'Redactle', 'lower', 'guesses', 'daily', NULL, NULL, '00:00', 5),
  ('time-guesser', 'Time Guesser', 'higher', 'score', 'daily', NULL, NULL, '00:00', 6),
  ('semantle', 'Semantle', 'lower', 'guesses', 'daily', NULL, NULL, '00:00', 7),
  ('farflung', 'Farflung', 'higher', 'score', 'daily', NULL, NULL, '00:00', 8),
  ('eraly', 'Eraly', 'higher', 'score', 'daily', NULL, NULL, '00:00', 9),
  ('fermi', 'Fermi', 'lower', 'score', 'daily', NULL, NULL, '00:00', 10),
  ('hivemind', 'Hivemind', 'higher', 'score', 'daily', NULL, NULL, '00:00', 11),
  ('noillirk', 'Noillirk', 'higher', 'score', 'daily', NULL, NULL, '00:00', 12),
  ('world-warp', 'World Warp', 'higher', 'score', 'daily', NULL, NULL, '00:00', 13),
  ('medrare', 'MedRare', 'higher', 'score', 'daily', NULL, NULL, '00:00', 14),
  ('blird', 'Blird', 'lower', 'guesses', 'daily', NULL, 5, '00:00', 15),
  ('krillion-nyc', 'Krillion (NYC)', 'higher', 'score', 'daily', NULL, NULL, '00:00', 16),
  ('songless', 'Songless', 'lower', 'score', 'daily', NULL, NULL, '00:00', 17),
  ('closest-to-the-pin', 'Closest To The Pin', 'higher', 'score', 'daily', NULL, NULL, '00:00', 18),
  ('scorillion', 'Scorillion', 'higher', 'score', 'daily', NULL, NULL, '00:00', 19),
  ('deep-sleeper', 'Deep Sleeper', 'higher', 'score', 'daily', NULL, NULL, '00:00', 20),
  ('glyph', 'Glyph', 'lower', 'guesses', 'daily', NULL, 4, '00:00', 21),
  ('travle', 'Travle', 'lower', 'score', 'daily', NULL, NULL, '00:00', 22),
  ('factoroid', 'Factoroid', 'higher', 'score', 'daily', NULL, NULL, '00:00', 23),
  ('globle', 'Globle', 'lower', 'guesses', 'daily', NULL, NULL, '00:00', 24),
  ('flagle', 'Flagle', 'lower', 'guesses', 'daily', NULL, 6, '00:00', 25),
  ('paint-swirl', 'PaintSwirl', 'higher', 'score', 'daily', NULL, NULL, '00:00', 26),
  ('cinenerdle', 'CineNerdle', 'lower', 'score', 'daily', NULL, NULL, '00:00', 27)
ON CONFLICT (slug) DO NOTHING;

UPDATE games SET active = FALSE WHERE slug IN ('hivemind', 'factoroid');
UPDATE games SET created_at = TIMESTAMPTZ '2020-01-01 00:00:00+00';

CREATE TABLE IF NOT EXISTS groups (
  group_id SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  tagline VARCHAR(160),
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  invite_token VARCHAR(64) NOT NULL UNIQUE,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_by INTEGER NOT NULL REFERENCES users (user_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id INTEGER NOT NULL REFERENCES groups (group_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id),
  role VARCHAR(16) NOT NULL,
  alert_messages BOOLEAN NOT NULL DEFAULT TRUE,
  alert_scores BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (group_id, user_id),
  CONSTRAINT group_members_role_check CHECK (role IN ('curator', 'fellow'))
);

CREATE INDEX IF NOT EXISTS group_members_user_idx ON group_members (user_id);

CREATE TABLE IF NOT EXISTS group_games (
  group_id INTEGER NOT NULL REFERENCES groups (group_id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games (game_id),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  active_on DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (group_id, game_id)
);

DROP TRIGGER IF EXISTS groups_set_updated_at ON groups;
CREATE TRIGGER groups_set_updated_at
  BEFORE UPDATE ON groups
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS group_games_set_updated_at ON group_games;
CREATE TRIGGER group_games_set_updated_at
  BEFORE UPDATE ON group_games
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- One row per player, game, and puzzle. A second paste of that puzzle is rejected.
-- Songless keeps every genre on that one row in genres. A later paste may add a genre.
-- It does not change a genre already stored. category stays empty for Songless.
-- score is the points total when rank_basis = score.
-- Fermi stores the printed multiple, so the column is numeric. Lower wins.
-- guesses is the solve count when rank_basis = guesses.
-- Wordle leaves guesses null when unsolved. Redactle stores the count either way.
-- duration_seconds and hints are set for games that report them.

CREATE TABLE IF NOT EXISTS scores (
  score_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (user_id),
  game_id INTEGER NOT NULL REFERENCES games (game_id),
  puzzle_number INTEGER NOT NULL,
  raw_paste TEXT NOT NULL,
  snippet TEXT NOT NULL,
  image_url TEXT, -- picture from POST /api/uploads, or null
  caption TEXT, -- optional note on the post; null when the score has none
  score NUMERIC(12, 2),
  guesses INTEGER,
  solved BOOLEAN NOT NULL DEFAULT TRUE,
  duration_seconds INTEGER,
  hints INTEGER,
  category TEXT NOT NULL DEFAULT '', -- empty; Songless genres live in genres
  genres JSONB NOT NULL DEFAULT '[]'::jsonb, -- Songless: [{category, score, snippet, solved}]
  played_on DATE NOT NULL, -- puzzle post day, not the upload day
  source VARCHAR(253) NOT NULL DEFAULT 'daily_score', -- daily_score, or the partner site host
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT scores_puzzle_number_check CHECK (puzzle_number >= 0),
  CONSTRAINT scores_score_check CHECK (score IS NULL OR score >= 0),
  CONSTRAINT scores_guesses_check CHECK (guesses IS NULL OR (guesses >= 1 AND guesses <= 9999)),
  CONSTRAINT scores_duration_check CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  CONSTRAINT scores_hints_check CHECK (hints IS NULL OR hints >= 0),
  CONSTRAINT scores_category_check CHECK (category IN ('', 'top-hits', 'pop', 'rock', 'hip-hop', 'edm')),
  CONSTRAINT scores_genres_check CHECK (jsonb_typeof(genres) = 'array'),
  CONSTRAINT scores_caption_check CHECK (
    caption IS NULL OR char_length(btrim(caption)) BETWEEN 1 AND 280
  ),
  CONSTRAINT scores_source_check CHECK (source ~ '^[a-z0-9._:-]{1,253}$'),
  CONSTRAINT scores_value_check CHECK (
    (score IS NOT NULL AND guesses IS NULL AND solved = TRUE)
    OR (score IS NULL AND guesses IS NOT NULL AND solved = TRUE)
    OR (score IS NULL AND guesses IS NULL AND solved = FALSE)
    OR (score IS NULL AND guesses IS NOT NULL AND solved = FALSE)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS scores_user_game_puzzle_category_uidx
  ON scores (user_id, game_id, puzzle_number, category);

CREATE INDEX IF NOT EXISTS scores_game_puzzle_idx
  ON scores (game_id, puzzle_number);

CREATE INDEX IF NOT EXISTS scores_game_updated_idx
  ON scores (game_id, updated_at);

CREATE INDEX IF NOT EXISTS scores_created_idx
  ON scores (created_at DESC, score_id DESC);

CREATE INDEX IF NOT EXISTS scores_user_created_idx
  ON scores (user_id, created_at DESC, score_id DESC);

-- Where a score was confirmed. Replaced on each post for that score.
CREATE TABLE IF NOT EXISTS score_publications (
  score_id INTEGER NOT NULL REFERENCES scores (score_id) ON DELETE CASCADE,
  group_id INTEGER NOT NULL REFERENCES groups (group_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (score_id, group_id)
);

CREATE INDEX IF NOT EXISTS score_publications_group_idx
  ON score_publications (group_id);

-- One like per reader per score.
CREATE TABLE IF NOT EXISTS score_likes (
  score_id INTEGER NOT NULL REFERENCES scores (score_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (score_id, user_id)
);

-- A short note on a filed score. The author can delete it.
CREATE TABLE IF NOT EXISTS score_comments (
  comment_id SERIAL PRIMARY KEY,
  score_id INTEGER NOT NULL REFERENCES scores (score_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT score_comments_body_check CHECK (
    char_length(btrim(body)) <= 500
    AND (char_length(btrim(body)) >= 1 OR image_url IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS score_comments_score_created_idx
  ON score_comments (score_id, created_at, comment_id);

-- One like per reader per comment.
CREATE TABLE IF NOT EXISTS comment_likes (
  comment_id INTEGER NOT NULL REFERENCES score_comments (comment_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (comment_id, user_id)
);

-- A signed-in reader flags a comment. One flag per reader per comment.
CREATE TABLE IF NOT EXISTS comment_reports (
  report_id SERIAL PRIMARY KEY,
  comment_id INTEGER NOT NULL REFERENCES score_comments (comment_id) ON DELETE CASCADE,
  reporter_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  reason_code VARCHAR(40) NOT NULL,
  details TEXT,
  seen BOOLEAN NOT NULL DEFAULT FALSE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT comment_reports_reporter_uidx UNIQUE (comment_id, reporter_id),
  CONSTRAINT comment_reports_reason_check CHECK (reason_code IN (
    'spam_scams',
    'harassment_bullying',
    'hate_discrimination',
    'violence_threats',
    'sexual_explicit',
    'self_harm_dangerous',
    'child_safety',
    'illegal_goods',
    'ip_impersonation',
    'age_rating',
    'other'
  )),
  CONSTRAINT comment_reports_details_check CHECK (
    details IS NULL OR char_length(details) <= 2000
  )
);

CREATE INDEX IF NOT EXISTS comment_reports_created_idx
  ON comment_reports (created_at DESC, report_id DESC);

CREATE INDEX IF NOT EXISTS comment_reports_open_idx
  ON comment_reports (seen)
  WHERE hidden = FALSE;

-- Caption and picture edits are not a new filing. Gameplay columns still stamp updated_at.
CREATE OR REPLACE FUNCTION set_scores_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.game_id IS DISTINCT FROM OLD.game_id
    OR NEW.puzzle_number IS DISTINCT FROM OLD.puzzle_number
    OR NEW.raw_paste IS DISTINCT FROM OLD.raw_paste
    OR NEW.snippet IS DISTINCT FROM OLD.snippet
    OR NEW.score IS DISTINCT FROM OLD.score
    OR NEW.guesses IS DISTINCT FROM OLD.guesses
    OR NEW.solved IS DISTINCT FROM OLD.solved
    OR NEW.duration_seconds IS DISTINCT FROM OLD.duration_seconds
    OR NEW.hints IS DISTINCT FROM OLD.hints
    OR NEW.category IS DISTINCT FROM OLD.category
    OR NEW.genres IS DISTINCT FROM OLD.genres
    OR NEW.played_on IS DISTINCT FROM OLD.played_on
  THEN
    NEW.updated_at = NOW();
  ELSE
    NEW.updated_at = OLD.updated_at;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS scores_set_updated_at ON scores;
CREATE TRIGGER scores_set_updated_at
  BEFORE UPDATE ON scores
  FOR EACH ROW
  EXECUTE FUNCTION set_scores_updated_at();

-- A signed-in reader asks for a game the parsers do not recognize yet.
CREATE TABLE IF NOT EXISTS game_requests (
  request_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  game_name VARCHAR(80) NOT NULL,
  note TEXT,
  seen BOOLEAN NOT NULL DEFAULT FALSE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  reply TEXT,
  replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS game_requests_user_idx ON game_requests (user_id);

-- One parlor per group, created with the group. Members post text.
CREATE TABLE IF NOT EXISTS parlors (
  parlor_id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL UNIQUE REFERENCES groups (group_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS parlor_messages (
  message_id SERIAL PRIMARY KEY,
  parlor_id INTEGER NOT NULL REFERENCES parlors (parlor_id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games (game_id),
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'chat',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT parlor_messages_body_check CHECK (char_length(body) BETWEEN 1 AND 2000),
  CONSTRAINT parlor_messages_kind_check CHECK (kind IN ('chat', 'standings'))
);

CREATE INDEX IF NOT EXISTS parlor_messages_game_idx
  ON parlor_messages (parlor_id, game_id, message_id DESC);

-- One reaction per member per message. Sending the same kind again removes it.
CREATE TABLE IF NOT EXISTS parlor_reactions (
  message_id INTEGER NOT NULL REFERENCES parlor_messages (message_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (message_id, user_id),
  CONSTRAINT parlor_reactions_kind_check CHECK (
    kind IN ('heart', 'up', 'down', 'haha', 'exclaim', 'question')
  )
);

CREATE INDEX IF NOT EXISTS parlor_reactions_message_idx ON parlor_reactions (message_id);

-- How far each member has read a parlor. Unread is every later message from someone else.
CREATE TABLE IF NOT EXISTS parlor_reads (
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  group_id INTEGER NOT NULL REFERENCES groups (group_id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games (game_id),
  last_read_message_id INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, group_id, game_id)
);

DROP TRIGGER IF EXISTS parlor_reads_set_updated_at ON parlor_reads;
CREATE TRIGGER parlor_reads_set_updated_at
  BEFORE UPDATE ON parlor_reads
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- Capacitor push token. One row per device. Sign-out deletes the caller's token.
CREATE TABLE IF NOT EXISTS device_tokens (
  device_token_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  fcm_token TEXT NOT NULL UNIQUE,
  platform VARCHAR(16) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT device_tokens_platform_check CHECK (platform IN ('ios', 'android', 'web'))
);

CREATE INDEX IF NOT EXISTS device_tokens_user_idx ON device_tokens (user_id);

DROP TRIGGER IF EXISTS device_tokens_set_updated_at ON device_tokens;
CREATE TRIGGER device_tokens_set_updated_at
  BEFORE UPDATE ON device_tokens
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- One row per directed request. The other direction of a pending pair is an accept.
CREATE TABLE IF NOT EXISTS friendships (
  friendship_id SERIAL PRIMARY KEY,
  requester_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  addressee_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT friendships_distinct CHECK (requester_id <> addressee_id),
  CONSTRAINT friendships_status_check CHECK (status IN ('pending', 'accepted', 'declined')),
  CONSTRAINT friendships_pair_uidx UNIQUE (requester_id, addressee_id)
);

CREATE INDEX IF NOT EXISTS friendships_addressee_idx ON friendships (addressee_id, status);
CREATE INDEX IF NOT EXISTS friendships_requester_idx ON friendships (requester_id, status);

DROP TRIGGER IF EXISTS friendships_set_updated_at ON friendships;
CREATE TRIGGER friendships_set_updated_at
  BEFORE UPDATE ON friendships
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- A block hides posts in both directions. The blocked reader cannot comment.
CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  blocked_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT user_blocks_distinct CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS user_blocks_blocked_idx ON user_blocks (blocked_id);

-- Games a reader is playing. No row means the catalog game stays on.
CREATE TABLE IF NOT EXISTS user_games (
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games (game_id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER,
  PRIMARY KEY (user_id, game_id)
);

CREATE INDEX IF NOT EXISTS user_games_user_idx ON user_games (user_id);

-- A like, a comment, a mention, a friend request, or a friend accept for one reader.
CREATE TABLE IF NOT EXISTS notifications (
  notification_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES users (user_id) ON DELETE SET NULL,
  kind VARCHAR(32) NOT NULL,
  score_id INTEGER REFERENCES scores (score_id) ON DELETE CASCADE,
  friendship_id INTEGER REFERENCES friendships (friendship_id) ON DELETE CASCADE,
  comment_id INTEGER REFERENCES score_comments (comment_id) ON DELETE CASCADE,
  body TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT notifications_kind_check CHECK (kind IN (
    'like',
    'comment',
    'comment_like',
    'comment_flag',
    'friend_request',
    'mention',
    'friend_accept',
    'game_request',
    'feature_request',
    'bug_report',
    'developer_support',
    'game_request_reply',
    'feature_request_reply',
    'bug_report_reply',
    'developer_support_reply',
    'top_story'
  ))
);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_unread_idx
  ON notifications (user_id)
  WHERE read_at IS NULL;

-- Friends tagged in a comment body.
CREATE TABLE IF NOT EXISTS comment_mentions (
  comment_id INTEGER NOT NULL REFERENCES score_comments (comment_id) ON DELETE CASCADE,
  mentioned_user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  PRIMARY KEY (comment_id, mentioned_user_id)
);

CREATE INDEX IF NOT EXISTS comment_mentions_user_idx
  ON comment_mentions (mentioned_user_id);

-- Friends tagged with @handle in a score caption.
CREATE TABLE IF NOT EXISTS score_mentions (
  score_id INTEGER NOT NULL REFERENCES scores (score_id) ON DELETE CASCADE,
  mentioned_user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  PRIMARY KEY (score_id, mentioned_user_id)
);

CREATE INDEX IF NOT EXISTS score_mentions_user_idx
  ON score_mentions (mentioned_user_id);

-- An error a reader sent to the admin desk.
CREATE TABLE IF NOT EXISTS bug_reports (
  bug_report_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  detail TEXT,
  seen BOOLEAN NOT NULL DEFAULT FALSE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  reply TEXT,
  replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS bug_reports_user_idx ON bug_reports (user_id);

-- A signed-in reader asks for a product change.
CREATE TABLE IF NOT EXISTS feature_requests (
  feature_request_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  seen BOOLEAN NOT NULL DEFAULT FALSE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  reply TEXT,
  replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS feature_requests_user_idx ON feature_requests (user_id);

-- Signed-in developers ask for help from the developers site.
CREATE TABLE IF NOT EXISTS developer_support_requests (
  support_request_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  seen BOOLEAN NOT NULL DEFAULT FALSE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  reply TEXT,
  replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS developer_support_requests_user_idx
  ON developer_support_requests (user_id);

CREATE TABLE IF NOT EXISTS developer_support_messages (
  message_id SERIAL PRIMARY KEY,
  support_request_id INTEGER NOT NULL REFERENCES developer_support_requests (support_request_id) ON DELETE CASCADE,
  author_user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  from_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS developer_support_messages_request_idx
  ON developer_support_messages (support_request_id, created_at, message_id);

-- Permanent trophy awards for signed-in readers.
-- Global trophies keep game_id null. New High and per-game volume set game_id.
-- Podium is one place per reader per game per day (played_on) and can demote.
-- Day-game metals are one row per reader per local filing day.
CREATE TABLE IF NOT EXISTS user_trophies (
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  trophy_id VARCHAR(32) NOT NULL,
  awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source_score_id INTEGER REFERENCES scores (score_id) ON DELETE SET NULL,
  award_count INTEGER NOT NULL DEFAULT 1,
  game_id INTEGER REFERENCES games (game_id) ON DELETE CASCADE,
  played_on DATE,
  CONSTRAINT user_trophies_id_check CHECK (
    trophy_id IN (
      'first_filing',
      'daily_sweep',
      'week_streak_7',
      'day_games_bronze',
      'day_games_silver',
      'day_games_gold',
      'filed_1',
      'filed_10',
      'filed_100',
      'filed_250',
      'filed_1000',
      'game_filed_1',
      'game_filed_10',
      'game_filed_100',
      'game_filed_250',
      'game_filed_1000',
      'new_high_gold',
      'new_high_silver',
      'new_high_bronze',
      'podium_gold',
      'podium_silver',
      'podium_bronze'
    )
  ),
  CONSTRAINT user_trophies_game_scope_check CHECK (
    (
      trophy_id IN (
        'first_filing',
        'daily_sweep',
        'week_streak_7',
        'day_games_bronze',
        'day_games_silver',
        'day_games_gold',
        'filed_1',
        'filed_10',
        'filed_100',
        'filed_250',
        'filed_1000'
      )
      AND game_id IS NULL
    )
    OR (
      trophy_id IN (
        'new_high_gold',
        'new_high_silver',
        'new_high_bronze',
        'podium_gold',
        'podium_silver',
        'podium_bronze',
        'game_filed_1',
        'game_filed_10',
        'game_filed_100',
        'game_filed_250',
        'game_filed_1000'
      )
      AND game_id IS NOT NULL
    )
  ),
  CONSTRAINT user_trophies_played_on_scope_check CHECK (
    (
      trophy_id IN ('podium_gold', 'podium_silver', 'podium_bronze')
      AND played_on IS NOT NULL
      AND game_id IS NOT NULL
    )
    OR (
      trophy_id IN ('day_games_bronze', 'day_games_silver', 'day_games_gold')
      AND played_on IS NOT NULL
      AND game_id IS NULL
    )
    OR (
      trophy_id = 'week_streak_7'
      AND played_on IS NOT NULL
      AND game_id IS NULL
    )
    OR (
      trophy_id NOT IN (
        'podium_gold',
        'podium_silver',
        'podium_bronze',
        'day_games_bronze',
        'day_games_silver',
        'day_games_gold',
        'week_streak_7'
      )
      AND played_on IS NULL
    )
  ),
  CONSTRAINT user_trophies_award_count_check CHECK (award_count >= 1)
);

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_user_trophy_game_uidx
  ON user_trophies (user_id, trophy_id, (COALESCE(game_id, 0)))
  WHERE trophy_id NOT IN (
    'podium_gold',
    'podium_silver',
    'podium_bronze',
    'day_games_bronze',
    'day_games_silver',
    'day_games_gold',
    'week_streak_7'
  );

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_week_streak_uidx
  ON user_trophies (user_id, trophy_id, played_on)
  WHERE trophy_id = 'week_streak_7';

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_podium_day_uidx
  ON user_trophies (user_id, game_id, played_on)
  WHERE trophy_id IN ('podium_gold', 'podium_silver', 'podium_bronze');

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_day_games_uidx
  ON user_trophies (user_id, trophy_id, played_on)
  WHERE trophy_id IN ('day_games_bronze', 'day_games_silver', 'day_games_gold');

CREATE INDEX IF NOT EXISTS user_trophies_user_awarded_idx
  ON user_trophies (user_id, awarded_at DESC);

CREATE INDEX IF NOT EXISTS user_trophies_score_idx
  ON user_trophies (source_score_id)
  WHERE source_score_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS user_trophies_game_idx
  ON user_trophies (game_id)
  WHERE game_id IS NOT NULL;

-- Partner OAuth. Codes and tokens are stored as SHA-256 hashes.
CREATE TABLE IF NOT EXISTS oauth_clients (
  client_id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  game_slug VARCHAR(32) REFERENCES games (slug),
  redirect_uris TEXT[] NOT NULL,
  allowed_origins TEXT[] NOT NULL,
  owner_user_id INTEGER REFERENCES users (user_id) ON DELETE SET NULL,
  requested_game_name VARCHAR(80),
  review_status VARCHAR(16) NOT NULL DEFAULT 'approved',
  review_note TEXT,
  client_secret_hash VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT oauth_clients_review_status_check CHECK (review_status IN ('pending', 'approved', 'rejected'))
);

CREATE INDEX IF NOT EXISTS oauth_clients_owner_idx
  ON oauth_clients (owner_user_id);

CREATE INDEX IF NOT EXISTS oauth_clients_review_idx
  ON oauth_clients (review_status);

INSERT INTO oauth_clients (client_id, name, game_slug, redirect_uris, allowed_origins, requested_game_name, review_status)
VALUES (
  'factoroid',
  'Factoroid',
  'factoroid',
  ARRAY['https://factoroid.io/oauth/callback'],
  ARRAY['https://factoroid.io'],
  'Factoroid',
  'approved'
)
ON CONFLICT (client_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS oauth_grants (
  grant_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  client_id VARCHAR(64) NOT NULL REFERENCES oauth_clients (client_id),
  scope TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS oauth_grants_active_uidx
  ON oauth_grants (user_id, client_id)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS oauth_grants_user_idx
  ON oauth_grants (user_id);

CREATE TABLE IF NOT EXISTS oauth_authorization_codes (
  code_hash VARCHAR(64) PRIMARY KEY,
  client_id VARCHAR(64) NOT NULL REFERENCES oauth_clients (client_id),
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  grant_id INTEGER NOT NULL REFERENCES oauth_grants (grant_id) ON DELETE CASCADE,
  redirect_uri TEXT NOT NULL,
  scope TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS oauth_authorization_codes_user_idx
  ON oauth_authorization_codes (user_id);

CREATE TABLE IF NOT EXISTS oauth_tokens (
  token_hash VARCHAR(64) PRIMARY KEY,
  grant_id INTEGER NOT NULL REFERENCES oauth_grants (grant_id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT oauth_tokens_kind_check CHECK (kind IN ('access', 'refresh'))
);

CREATE INDEX IF NOT EXISTS oauth_tokens_grant_idx
  ON oauth_tokens (grant_id);

CREATE TABLE IF NOT EXISTS tiktok_posts (
  video_id VARCHAR(32) PRIMARY KEY,
  url TEXT NOT NULL,
  title VARCHAR(280) NOT NULL DEFAULT '',
  posted_at TIMESTAMPTZ NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS tiktok_posts_posted_at_idx
  ON tiktok_posts (posted_at DESC);

CREATE TABLE IF NOT EXISTS product_updates (
  update_id SERIAL PRIMARY KEY,
  headline VARCHAR(280) NOT NULL,
  body TEXT NOT NULL,
  git_from VARCHAR(64),
  git_to VARCHAR(64) NOT NULL,
  posted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS product_updates_posted_at_idx
  ON product_updates (posted_at DESC);

CREATE TABLE IF NOT EXISTS news_stories (
  story_key VARCHAR(80) PRIMARY KEY,
  kind VARCHAR(32) NOT NULL,
  headline VARCHAR(280) NOT NULL,
  href TEXT,
  score_id INTEGER REFERENCES scores (score_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS news_likes (
  story_key VARCHAR(80) NOT NULL REFERENCES news_stories (story_key) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (story_key, user_id)
);

CREATE TABLE IF NOT EXISTS news_comments (
  comment_id SERIAL PRIMARY KEY,
  story_key VARCHAR(80) NOT NULL REFERENCES news_stories (story_key) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT news_comments_body_check CHECK (
    char_length(btrim(body)) >= 1
    AND char_length(btrim(body)) <= 500
  )
);

CREATE INDEX IF NOT EXISTS news_comments_story_created_idx
  ON news_comments (story_key, created_at, comment_id);

CREATE TABLE IF NOT EXISTS news_comment_likes (
  comment_id INTEGER NOT NULL REFERENCES news_comments (comment_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS news_top_notices (
  story_id VARCHAR(80) PRIMARY KEY,
  notified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
