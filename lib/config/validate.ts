import type { Announcement, BanDurations, GameRules, SiteConfig } from './defaults';

/** Returns what is wrong with a value, e.g. "must be true or false", or null if it is valid. */
type Check = (value: unknown) => string | null;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const integer = (min: number, max: number): Check => (value) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max
    ? null
    : `must be a whole number from ${min} to ${max}`;

const boolean: Check = (value) => (typeof value === 'boolean' ? null : 'must be true or false');

const text: Check = (value) => (typeof value === 'string' ? null : 'must be text');

const requiredText: Check = (value) =>
  typeof value === 'string' && value.trim() !== '' ? null : 'must not be empty';

const oneOf = (...options: Array<string | number>): Check => (value) =>
  options.includes(value as string | number) ? null : `must be one of: ${options.join(', ')}`;

/** Checks each field given. Unknown fields are rejected; missing ones only if `complete` is set. */
function checkFields(
  value: unknown,
  checks: Record<string, Check>,
  path: string,
  complete = false
): string[] {
  if (!isPlainObject(value)) return [`${path || 'changes'} must be an object`];
  const prefix = path ? `${path}.` : '';
  const errors: string[] = [];
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(checks, key)) {
      errors.push(`${prefix}${key} is not a known setting`);
      continue;
    }
    const problem = checks[key](value[key]);
    if (problem) errors.push(`${prefix}${key} ${problem}`);
  }
  if (complete) {
    for (const key of Object.keys(checks)) {
      if (!Object.hasOwn(value, key)) errors.push(`${prefix}${key} is missing`);
    }
  }
  return errors;
}

const DAY = integer(0, 6);
const HOUR = integer(0, 23);
const BAN_DAYS = integer(0, 3650);
const PLAYERS = integer(1, 500);
const TEAM_SIZE = integer(1, 50);

const GAME_DAY: Record<string, Check> = { day: DAY, dayName: requiredText, time: requiredText };
const REGISTRATION_WINDOW: Record<string, Check> = {
  day: DAY, dayName: requiredText, openHour: HOUR, closeHour: HOUR,
};

const BAN_DURATIONS: Record<keyof BanDurations, Check> = {
  NOT_READY: BAN_DAYS, CANCEL: BAN_DAYS, CANCEL_GAME_DAY: BAN_DAYS, LATE: BAN_DAYS, NO_SHOW: BAN_DAYS,
};
const ANNOUNCEMENT: Record<keyof Announcement, Check> = {
  enabled: boolean,
  title: text,
  message: text,
  type: oneOf('info', 'warning', 'success', 'error'),
  dismissible: boolean,
};
const GAME_RULES: Record<keyof GameRules, Check> = {
  timeAndScore: text, teams: text, referee: text, lateTig: text, conduct: text,
};

type SimpleKey = Exclude<
  keyof SiteConfig,
  'gameDays' | 'registrationWindows' | 'banDurations' | 'announcement' | 'gameRules'
>;
const SIMPLE: Record<SimpleKey, Check> = {
  location: text,
  timezoneOffset: integer(-12, 14),
  registrationForceClosed: boolean,
  guaranteedSpots: PLAYERS,
  maxPlayers: PLAYERS,
  gracePeriodMinutes: integer(1, 10080),
  defaultTeamMode: oneOf(2, 3),
  playersPerTeam2Mode: TEAM_SIZE,
  playersPerTeam3Mode: TEAM_SIZE,
  gameDayBanThresholdHour: HOUR,
  lateThresholdMinutes: integer(1, 1440),
};

// Updates are merged into the saved config, so these may be partial
const OBJECTS: Record<string, Record<string, Check>> = {
  banDurations: BAN_DURATIONS,
  announcement: ANNOUNCEMENT,
  gameRules: GAME_RULES,
};
// Arrays replace the saved ones, so every entry has to be complete
const LISTS: Record<string, Record<string, Check>> = {
  gameDays: GAME_DAY,
  registrationWindows: REGISTRATION_WINDOW,
};

/** Checks the settings in an update. Returns a list of problems, empty if it is valid. */
export function validateConfigChanges(changes: unknown): string[] {
  if (!isPlainObject(changes)) return ['changes must be an object'];
  if (Object.keys(changes).length === 0) return ['changes must include at least one setting'];

  const errors: string[] = [];
  // No prototype, so a "__proto__" key is kept and rejected like any unknown setting
  const simple: Record<string, unknown> = Object.create(null);
  for (const [key, value] of Object.entries(changes)) {
    if (Object.hasOwn(OBJECTS, key)) {
      errors.push(...checkFields(value, OBJECTS[key], key));
    } else if (Object.hasOwn(LISTS, key)) {
      if (!Array.isArray(value) || value.length === 0) {
        errors.push(`${key} must have at least one entry`);
      } else {
        value.forEach((entry, i) => errors.push(...checkFields(entry, LISTS[key], `${key}[${i}]`, true)));
      }
    } else {
      simple[key] = value;
    }
  }
  return [...errors, ...checkFields(simple, SIMPLE, '')];
}

/**
 * Checks settings that depend on each other, using the config as it would be saved.
 * Only looks at the ones being changed, so an old problem can't block unrelated updates.
 */
export function validateConfigConsistency(config: SiteConfig, changedKeys: Array<keyof SiteConfig>): string[] {
  const errors: string[] = [];
  const changed = (...keys: Array<keyof SiteConfig>) => keys.some((key) => changedKeys.includes(key));

  if (changed('guaranteedSpots', 'maxPlayers') && config.guaranteedSpots > config.maxPlayers) {
    errors.push('guaranteedSpots must not be more than maxPlayers');
  }
  if (
    changed('gameDays', 'registrationWindows') &&
    config.gameDays.length !== config.registrationWindows.length
  ) {
    errors.push('gameDays and registrationWindows must have the same number of entries');
  }
  return errors;
}
