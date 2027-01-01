/**
 * Integration tests: admins can see who registered a player, other users cannot
 * @jest-environment node
 */

import { GET as getUsers } from '@/app/api/users/route';
import { GET as getBanned } from '@/app/api/admin/banned/route';
import { POST as banPlayer } from '@/app/api/admin/ban/route';
import { POST as removePlayer } from '@/app/api/admin/remove-player/route';
import { POST as selfRemove } from '@/app/api/self-remove/route';
import { POST as register } from '@/app/api/register/route';
import verifyLogin from '@/lib/utils/verify_login';
import { DEFAULT_CONFIG } from '@/lib/config/defaults';
import { getSiteConfig } from '@/lib/config/server';
import { auth } from '@/auth';
import { cleanupTestData, closeTestPool, createTestPlayer, createTestUser, getAllRecords, getTestPool } from '../helpers/testUtils';

jest.mock('@/lib/utils/db', () => ({
  __esModule: true,
  default: {
    connect: () => getTestPool().connect(),
    query: (text: string, params?: unknown[]) => getTestPool().query(text, params),
  },
}));
jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/utils/verify_login', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/utils/allowed_times', () => ({
  isRegistrationAllowed: async () => true,
  isGameDayAsync: async () => false,
}));
jest.mock('@/lib/config/server', () => ({ getSiteConfig: jest.fn() }));

const TABLES = ['players', 'banned_users', 'player_reliability_events', 'notification_outbox', 'admin_logs', 'users'];
const ADMIN_ID = 'admin-1';
const REGISTRANT_ID = 'registrant-1';
const OTHER_ID = 'other-1';
const REGISTRANT = { name: 'Rana Registrant', email: 'rana@example.com' };

const signIn = (user: { id: string; isAdmin: boolean } | null) =>
  jest.mocked(auth as unknown as () => Promise<unknown>).mockResolvedValue(user ? { user } : null);

const post = (body: unknown) =>
  new Request('http://localhost/api', { method: 'POST', body: JSON.stringify(body) }) as never;

describe('Who registered a player', () => {
  beforeEach(async () => {
    await cleanupTestData(TABLES);
    await createTestUser('admin@example.com', 'Admin', true, ADMIN_ID);
    await createTestUser(REGISTRANT.email, REGISTRANT.name, false, REGISTRANT_ID);
    await createTestUser('other@example.com', 'Other', false, OTHER_ID);
    await createTestPlayer('friend', 'Friend', true, REGISTRANT_ID);
    await createTestPlayer('legacy', 'Legacy', true, null);
    jest.mocked(getSiteConfig).mockResolvedValue(DEFAULT_CONFIG);
    signIn({ id: ADMIN_ID, isAdmin: true });
  });

  afterAll(async () => {
    await cleanupTestData(TABLES);
    await closeTestPool();
  });

  it('is shown to admins in the player list', async () => {
    const players = await (await getUsers()).json();
    expect(players).toEqual([
      expect.objectContaining({ intra: 'friend', registered_by: REGISTRANT }),
      expect.objectContaining({ intra: 'legacy', registered_by: null }),
    ]);
  });

  it.each([
    ['signed-out visitors', null],
    ['regular users', { id: REGISTRANT_ID, isAdmin: false }],
  ])('is hidden from %s', async (_label, user) => {
    signIn(user);
    const body = await (await getUsers()).text();
    expect(JSON.parse(body)).toHaveLength(2);
    expect(body).not.toContain('registered_by');
    expect(body).not.toContain(REGISTRANT.email);
  });

  it('is shown on the ban list and in the log after a ban', async () => {
    const response = await banPlayer(post({ userId: 'friend', reason: 'No Show without notice', duration: '30' }));
    expect(response.status).toBe(200);

    const banned = await (await getBanned({} as never)).json();
    expect(banned).toEqual([expect.objectContaining({ intra: 'friend', registered_by: REGISTRANT })]);
    const [log] = await getAllRecords('admin_logs');
    expect(log.details).toContain('Registered by: Rana Registrant');
  });

  it('is kept after a no-show player is removed from the list', async () => {
    const response = await removePlayer(post({ intra: 'friend', reason: 'NO_SHOW' }));
    expect(response.status).toBe(200);

    const banned = await (await getBanned({} as never)).json();
    expect(banned).toEqual([expect.objectContaining({ intra: 'friend', registered_by: REGISTRANT })]);
    const [log] = await getAllRecords('admin_logs');
    expect(log.details).toContain('Registered by: Rana Registrant');
  });

  describe('banning a player', () => {
    const registerAs = async (userId: string, intra: string) => {
      signIn({ id: userId, isAdmin: false });
      return (await register(post({ name: 'Someone', intra }))).status;
    };

    beforeEach(() => {
      // Mirrors the real lookup: unverified logins keep what the user typed
      jest.mocked(verifyLogin).mockResolvedValue({ name: '', intra: '', verified: false, created_at: '' });
    });

    it('does not ban the registrant by default', async () => {
      expect((await removePlayer(post({ intra: 'friend', reason: 'NO_SHOW' }))).status).toBe(200);

      expect(await registerAs(REGISTRANT_ID, 'another')).toBe(200);
      expect(await registerAs(REGISTRANT_ID, 'friend')).toBe(403);
      expect(await registerAs(ADMIN_ID, 'FRIEND')).toBe(403);
    });

    it.each([
      ['removing', () => removePlayer(post({ intra: 'friend', reason: 'NO_SHOW', banRegistrant: true }))],
      ['banning', () => banPlayer(post({ userId: 'friend', reason: 'Fake', duration: '7', banRegistrant: true }))],
    ])('also bans the registrant when the admin chooses to while %s', async (_label, act) => {
      expect((await act()).status).toBe(200);

      const [ban] = await (await getBanned({} as never)).json();
      expect(ban.registrant_banned).toBe(true);
      const [log] = await getAllRecords('admin_logs');
      expect(log.details).toContain('Rana Registrant (also banned)');
      expect(await registerAs(REGISTRANT_ID, 'another')).toBe(403);
    });

    it('stops a banned player from registering anyone with their own 42 account', async () => {
      await getTestPool().query("UPDATE users SET intra_login = 'friend' WHERE id = $1", [OTHER_ID]);
      expect(await registerAs(OTHER_ID, 'before')).toBe(200);
      signIn({ id: ADMIN_ID, isAdmin: true });
      await removePlayer(post({ intra: 'friend', reason: 'NO_SHOW' }));

      expect(await registerAs(OTHER_ID, 'after')).toBe(403);
      expect(await registerAs(REGISTRANT_ID, 'after')).toBe(200);
    });

    it('stops a banned player without a 42 login who registered under their own name', async () => {
      await createTestPlayer('rana', 'rana registrant', false, REGISTRANT_ID);
      await removePlayer(post({ intra: 'rana', reason: 'NO_SHOW' }));
      expect(await registerAs(REGISTRANT_ID, 'another')).toBe(403);
    });

    it('lets the player register people again once the ban has ended', async () => {
      await getTestPool().query("UPDATE users SET intra_login = 'friend' WHERE id = $1", [OTHER_ID]);
      await removePlayer(post({ intra: 'friend', reason: 'NO_SHOW' }));
      await getTestPool().query("UPDATE banned_users SET banned_until = NOW() - INTERVAL '1 minute'");
      expect(await registerAs(OTHER_ID, 'after')).toBe(200);
    });

    it.each([
      ['cancelling', () => { signIn({ id: REGISTRANT_ID, isAdmin: false }); return selfRemove(post({ intra: 'friend', reason: 'CANCEL' })); }],
      ['an admin removal', () => removePlayer(post({ intra: 'friend', reason: 'LATE' }))],
    ])('keeps a longer existing ban after %s', async (_label, act) => {
      await banPlayer(post({ userId: 'friend', reason: 'Serious', duration: '60', banRegistrant: true }));
      const [before] = await getAllRecords('banned_users');

      expect((await act()).status).toBe(200);

      expect(await getAllRecords('players')).toHaveLength(1);
      expect(await getAllRecords('banned_users')).toEqual([before]);
    });

    it('extends a shorter existing ban when cancelling', async () => {
      await banPlayer(post({ userId: 'friend', reason: 'Quick', duration: '1' }));
      const [before] = await getAllRecords('banned_users');
      signIn({ id: REGISTRANT_ID, isAdmin: false });
      await selfRemove(post({ intra: 'friend', reason: 'CANCEL' }));
      const [after] = await getAllRecords('banned_users');
      expect(after.banned_until.getTime()).toBeGreaterThan(before.banned_until.getTime());
      expect(after.reason).toContain('Cancel');
    });

    it('ignores the option when the registrant is unknown', async () => {
      expect((await removePlayer(post({ intra: 'legacy', reason: 'NO_SHOW', banRegistrant: true }))).status).toBe(200);
      const [ban] = await (await getBanned({} as never)).json();
      expect(ban.registrant_banned).toBe(false);
    });
  });
});
