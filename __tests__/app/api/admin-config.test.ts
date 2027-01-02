/**
 * Tests for settings validation in /api/admin/config
 * @jest-environment node
 */

import { PATCH } from '@/app/api/admin/config/route';
import { auth } from '@/auth';
import { DEFAULT_CONFIG } from '@/lib/config/defaults';
import { validateConfigChanges } from '@/lib/config/validate';
import { logAdminAction } from '@/lib/utils/adminLogger';
import pool from '@/lib/utils/db';

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/utils/adminLogger', () => ({ logAdminAction: jest.fn() }));
jest.mock('@/lib/utils/db', () => ({
  __esModule: true,
  default: { connect: jest.fn(), query: jest.fn() },
}));

const { gameDays, registrationWindows } = DEFAULT_CONFIG;

describe('validateConfigChanges', () => {
  it('accepts the default config', () => {
    expect(validateConfigChanges(DEFAULT_CONFIG)).toEqual([]);
  });

  it('accepts partial updates, including partial nested ones', () => {
    expect(validateConfigChanges({ maxPlayers: 30 })).toEqual([]);
    expect(validateConfigChanges({ banDurations: { LATE: 0 } })).toEqual([]);
  });

  it.each([
    ['a missing payload', undefined],
    ['an array', []],
    ['no settings', {}],
    ['an unknown setting', { maxPlayer: 40 }],
    ['an inherited property name', { toString: 'x' }],
    ['a __proto__ key', JSON.parse('{"__proto__": {"maxPlayers": "x"}}')],
    ['a number as text', { maxPlayers: '40' }],
    ['a fraction', { maxPlayers: 20.5 }],
    ['null', { guaranteedSpots: null }],
    ['a number below the minimum', { guaranteedSpots: 0 }],
    ['an hour above 23', { gameDayBanThresholdHour: 24 }],
    ['an unsupported team mode', { defaultTeamMode: 4 }],
    ['text for a boolean', { registrationForceClosed: 'false' }],
    ['a negative ban', { banDurations: { LATE: -1 } }],
    ['an unknown ban reason', { banDurations: { OTHER: 5 } }],
    ['null for a group of settings', { banDurations: null }],
    ['an unknown announcement type', { announcement: { type: 'loud' } }],
    ['rules that are not text', { gameRules: { teams: ['a'] } }],
    ['no game days', { gameDays: [] }],
    ['a game day that is not an object', { gameDays: [1] }],
    ['an incomplete registration window', { registrationWindows: [{ day: 0, dayName: 'Sunday', openHour: 12 }] }],
    ['a day outside the week', { gameDays: [{ ...gameDays[0], day: 7 }] }],
  ])('rejects %s', (_name, changes) => {
    expect(validateConfigChanges(changes)).not.toEqual([]);
  });

  it('names the setting that is wrong', () => {
    expect(validateConfigChanges({ gameDays: [{ ...gameDays[0], day: 9 }] })).toEqual([
      'gameDays[0].day must be a whole number from 0 to 6',
    ]);
  });
});

describe('PATCH /api/admin/config', () => {
  const release = jest.fn();
  let query: jest.Mock;

  const patch = (body: string) =>
    PATCH(new Request('http://localhost/api/admin/config', { method: 'PATCH', body }) as never);
  const save = (changes: unknown) => patch(JSON.stringify({ changes, expectedVersion: 3 }));
  const ran = (sql: string) => query.mock.calls.some(([text]) => String(text).includes(sql));
  const useSavedConfig = (config: unknown) => {
    query = jest.fn(async (sql: string) =>
      sql.includes('FOR UPDATE') ? { rows: [{ config, version: 3 }] } : { rows: [] }
    );
    jest.mocked(pool.connect).mockResolvedValue({ query, release } as never);
  };

  beforeEach(() => {
    jest.mocked(auth as unknown as jest.Mock).mockResolvedValue({
      user: { id: 'admin-1', name: 'Admin', isAdmin: true },
    });
    useSavedConfig(DEFAULT_CONFIG);
  });

  it('saves a valid change and keeps the other settings', async () => {
    const response = await save({ banDurations: { LATE: 10 } });

    expect(response.status).toBe(200);
    const { config, version } = await response.json();
    expect(version).toBe(4);
    expect(config).toEqual({
      ...DEFAULT_CONFIG,
      banDurations: { ...DEFAULT_CONFIG.banDurations, LATE: 10 },
    });
    expect(ran('UPDATE site_config')).toBe(true);
    expect(ran('COMMIT')).toBe(true);
    expect(logAdminAction).toHaveBeenCalled();
  });

  it('rejects an invalid value before using the database', async () => {
    const response = await save({ maxPlayers: 'lots' });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'Invalid settings: maxPlayers must be a whole number from 1 to 500',
    });
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it.each(['not json', 'null'])('returns 400 for the body %s', async (body) => {
    expect((await patch(body)).status).toBe(400);
  });

  it.each([
    ['more guaranteed spots than saved max players', { guaranteedSpots: 41 }],
    ['game days without matching registration windows', { gameDays: gameDays.slice(0, 1) }],
  ])('rejects %s without saving', async (_name, changes) => {
    const response = await save(changes);

    expect(response.status).toBe(400);
    expect(ran('UPDATE site_config')).toBe(false);
    expect(ran('INSERT')).toBe(false);
    expect(ran('ROLLBACK')).toBe(true);
    expect(release).toHaveBeenCalled();
  });

  // The settings page sends every setting in a section, not just the edited one
  it('allows a new grace period when the saved player limits already conflict', async () => {
    useSavedConfig({ ...DEFAULT_CONFIG, guaranteedSpots: 50 });
    const limits = { guaranteedSpots: 50, maxPlayers: 40 };

    expect((await save({ ...limits, gracePeriodMinutes: 20 })).status).toBe(200);
    expect((await save({ ...limits, guaranteedSpots: 45, gracePeriodMinutes: 20 })).status).toBe(400);
  });

  it('allows force-closing registration when the saved schedule is mismatched', async () => {
    const saved = { ...DEFAULT_CONFIG, registrationWindows: registrationWindows.slice(0, 1) };
    useSavedConfig(saved);

    const response = await save({
      gameDays: saved.gameDays,
      registrationWindows: saved.registrationWindows,
      registrationForceClosed: true,
      location: saved.location,
      timezoneOffset: saved.timezoneOffset,
    });
    expect(response.status).toBe(200);
  });

  it('accepts a schedule change with matching entries', async () => {
    const response = await save({
      gameDays: gameDays.slice(0, 1),
      registrationWindows: registrationWindows.slice(0, 1),
    });
    expect(response.status).toBe(200);
  });
});
