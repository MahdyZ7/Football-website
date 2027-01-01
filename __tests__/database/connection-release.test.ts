/**
 * Runs routes against a pool with a single connection. Any query through the pool
 * while the route still holds its own connection would time out.
 * @jest-environment node
 */

import { Pool } from 'pg';
import { POST as selfRemove } from '@/app/api/self-remove/route';
import { PATCH as editName } from '@/app/api/edit-name/route';
import { PATCH as updateConfig } from '@/app/api/admin/config/route';
import { POST as configSnapshots } from '@/app/api/admin/config/snapshots/route';
import { invalidateConfigCache } from '@/lib/config/server';
import { DEFAULT_CONFIG } from '@/lib/config/defaults';
import { auth } from '@/auth';
import { cleanupTestData, closeTestPool, createTestPlayer, createTestUser, getAllRecords, getTestPool } from '../helpers/testUtils';

let mockPool: Pool;
jest.mock('@/lib/utils/db', () => ({
  __esModule: true,
  default: {
    connect: () => mockPool.connect(),
    query: (text: string, params?: unknown[]) => mockPool.query(text, params),
  },
}));
jest.mock('@/auth', () => ({ auth: jest.fn() }));

const USER_ID = 'user-1';
const TABLES = [
  'players', 'banned_users', 'player_reliability_events', 'notification_outbox',
  'admin_logs', 'site_config', 'site_config_snapshots', 'users',
];

const request = (body: unknown) =>
  new Request('http://localhost/api', { method: 'POST', body: JSON.stringify(body) }) as never;

const loggedActions = async () => (await getAllRecords('admin_logs')).map((log) => log.action);

describe('Routes with a single database connection', () => {
  beforeAll(async () => {
    // The test schema script does not create the site config tables
    await getTestPool().query(`
      CREATE TABLE IF NOT EXISTS site_config (
        id INTEGER PRIMARY KEY, config JSONB NOT NULL, version INTEGER NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW(), updated_by_user_id TEXT
      );
      CREATE TABLE IF NOT EXISTS site_config_snapshots (
        id SERIAL PRIMARY KEY, name TEXT NOT NULL, description TEXT, config JSONB NOT NULL,
        config_version INTEGER NOT NULL, is_auto BOOLEAN DEFAULT FALSE,
        created_by_user_id TEXT, created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    mockPool = new Pool({
      connectionString: process.env.TEST_DATABASE_URL,
      ssl: false,
      max: 1,
      connectionTimeoutMillis: 2000,
    });
  });

  beforeEach(async () => {
    await cleanupTestData(TABLES);
    invalidateConfigCache();
    await createTestUser('user@example.com', 'User', true, USER_ID);
    await createTestPlayer('friend', 'Friend', false, USER_ID);
    await getTestPool().query('INSERT INTO site_config (id, config, version) VALUES (1, $1, 1)', [
      JSON.stringify(DEFAULT_CONFIG),
    ]);
    jest.mocked(auth as unknown as () => Promise<unknown>).mockResolvedValue({
      user: { id: USER_ID, name: 'User', isAdmin: true },
    });
  });

  afterAll(async () => {
    await cleanupTestData(TABLES);
    await mockPool.end();
    await closeTestPool();
  });

  it('removes a registration without a ban during the grace period', async () => {
    const response = await selfRemove(request({ intra: 'friend' }));
    expect(response.status).toBe(200);
    expect(await getAllRecords('players')).toHaveLength(0);
    expect(await getAllRecords('banned_users')).toHaveLength(0);
    expect(await loggedActions()).toEqual(['self_remove_no_ban']);
  });

  it('removes a registration with a ban when cancelling', async () => {
    const response = await selfRemove(request({ intra: 'friend', reason: 'CANCEL' }));
    expect(response.status).toBe(200);
    expect((await response.json()).bannedUntil).toEqual(expect.any(String));
    expect(await getAllRecords('banned_users')).toEqual([expect.objectContaining({ id: 'friend' })]);
    expect(await loggedActions()).toEqual(['self_remove']);
  });

  it('requires a reason after the grace period and changes nothing', async () => {
    await getTestPool().query("UPDATE players SET created_at = NOW() - INTERVAL '1 hour'");
    expect((await selfRemove(request({ intra: 'friend' }))).status).toBe(400);
    expect(await getAllRecords('players')).toHaveLength(1);
    expect(await loggedActions()).toEqual([]);
  });

  it('edits a name', async () => {
    const response = await editName(request({ intra: 'friend', newName: 'Best Friend' }));
    expect(response.status).toBe(200);
    expect(await getAllRecords('players')).toEqual([expect.objectContaining({ name: 'Best Friend' })]);
    expect(await loggedActions()).toEqual(['name_edit']);
  });

  it('updates the config, then restores it from the automatic snapshot', async () => {
    const updated = await updateConfig(request({ changes: { maxPlayers: 30 }, expectedVersion: 1 }));
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ version: 2, config: { maxPlayers: 30 } });

    const [snapshot] = await getAllRecords('site_config_snapshots');
    const restored = await configSnapshots(request({ action: 'restore', snapshotId: snapshot.id }));
    expect(restored.status).toBe(200);
    expect(await restored.json()).toMatchObject({ version: 3, config: { maxPlayers: DEFAULT_CONFIG.maxPlayers } });
    expect(await loggedActions()).toEqual(['config_updated', 'config_restored']);
  });

  it('does not log a config update that was rejected', async () => {
    expect((await updateConfig(request({ changes: { maxPlayers: 30 }, expectedVersion: 9 }))).status).toBe(409);
    expect(await loggedActions()).toEqual([]);
  });
});
