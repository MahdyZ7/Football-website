export type SiteSettings = {
  id: number;
  game_time: string;
  registration_open_hour: number;
  registration_close_hour: number;
  location: string;
  main_list_size: number;
  max_players: number;
  default_team_size: number;
  default_num_teams: number;
  game_rules: string;
  tig_cancel_days: number;
  tig_cancel_gameday_days: number;
  tig_late_short_days: number;
  tig_late_long_days: number;
  tig_noshow_days: number;
  announcement_text: string | null;
  announcement_active: boolean;
  registration_closed: boolean;
  updated_at: string;
  updated_by: string | null;
};

export type RestorePoint = {
  id: number;
  label: string;
  snapshot: SiteSettings;
  created_at: string;
  created_by: string;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  id: 1,
  game_time: '21:00',
  registration_open_hour: 12,
  registration_close_hour: 22,
  location: 'Outdoor Pitch 2 - Active Al Maryah Island',
  main_list_size: 21,
  max_players: 40,
  default_team_size: 7,
  default_num_teams: 3,
  game_rules:
    'Games are 10 minutes long or until a team scores 2 goals. Winner stays on, loser rotates out. In case of a draw, the team that played consecutive games is out. If the first game ends in a draw, a coin toss will decide which team is out.',
  tig_cancel_days: 8,
  tig_cancel_gameday_days: 15,
  tig_late_short_days: 4,
  tig_late_long_days: 8,
  tig_noshow_days: 30,
  announcement_text: null,
  announcement_active: false,
  registration_closed: false,
  updated_at: new Date().toISOString(),
  updated_by: null,
};
