-- ============================================================================
-- Settings Migration Script
-- Adds site_settings and settings_restore_points tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS site_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  game_time TEXT NOT NULL DEFAULT '21:00',
  registration_open_hour INTEGER NOT NULL DEFAULT 12,
  registration_close_hour INTEGER NOT NULL DEFAULT 22,
  location TEXT NOT NULL DEFAULT 'Outdoor Pitch 2 - Active Al Maryah Island',
  main_list_size INTEGER NOT NULL DEFAULT 21,
  max_players INTEGER NOT NULL DEFAULT 40,
  default_team_size INTEGER NOT NULL DEFAULT 7,
  default_num_teams INTEGER NOT NULL DEFAULT 3,
  game_rules TEXT NOT NULL DEFAULT 'Games are 10 minutes long or until a team scores 2 goals. Winner stays on, loser rotates out. In case of a draw, the team that played consecutive games is out. If the first game ends in a draw, a coin toss will decide which team is out.',
  tig_cancel_days INTEGER NOT NULL DEFAULT 8,
  tig_cancel_gameday_days INTEGER NOT NULL DEFAULT 15,
  tig_late_short_days INTEGER NOT NULL DEFAULT 4,
  tig_late_long_days INTEGER NOT NULL DEFAULT 8,
  tig_noshow_days INTEGER NOT NULL DEFAULT 30,
  announcement_text TEXT,
  announcement_active BOOLEAN NOT NULL DEFAULT FALSE,
  registration_closed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_by TEXT,
  CONSTRAINT site_settings_single_row CHECK (id = 1)
);

-- Insert the default row if it doesn't exist
INSERT INTO site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS settings_restore_points (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL,
  snapshot JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by TEXT NOT NULL
);
