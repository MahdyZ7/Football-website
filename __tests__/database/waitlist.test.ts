/**
 * Integration tests that run the real registration, waitlist and notification code
 * @jest-environment node
 */

import type { Pool, PoolClient } from 'pg';
import { POST } from '@/app/api/register/route';
import { reconcileRegistrationOrder } from '@/lib/utils/waitlist';
import { sendRegistrationStatusNotifications } from '@/lib/utils/notifications';
import { DEFAULT_CONFIG } from '@/lib/config/defaults';
import verifyLogin from '@/lib/utils/verify_login';
import { getSiteConfig } from '@/lib/config/server';
import { isRegistrationAllowed } from '@/lib/utils/allowed_times';
import { auth } from '@/auth';
import { cleanupTestData, closeTestPool, createTestUser, getAllRecords, getTestPool } from '../helpers/testUtils';

// Route the app's pool to the shared test pool (the app pool requires SSL).
// `mockPool` lets a test substitute a smaller pool.
let mockPool: Pool | null = null;
jest.mock('@/lib/utils/db', () => ({
  __esModule: true,
  default: {
    connect: () => (mockPool ?? getTestPool()).connect(),
    query: (text: string, params?: unknown[]) => (mockPool ?? getTestPool()).query(text, params),
  },
}));
jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/utils/verify_login', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/utils/allowed_times', () => ({ isRegistrationAllowed: jest.fn() }));
jest.mock('@/lib/config/server', () => ({ getSiteConfig: jest.fn() }));

const TABLES = ['players', 'banned_users', 'player_reliability_events', 'notification_outbox', 'users'];
const USER_ID = '00000000-0000-0000-0000-000000000099';
const SPOTS = 2;

const register = (intra: string) =>
  POST(
    new Request('http://localhost/api/register', {
      method: 'POST',
      body: JSON.stringify({ name: intra, intra }),
    }) as never
  );

async function withClient<T>(fn: (client: PoolClient) => Promise<T>) {
  const client = await getTestPool().connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

async function playersInOrder() {
  const { rows } = await getTestPool().query(
    'SELECT intra, registration_status AS status, waitlist_position AS position FROM players ORDER BY created_at, intra'
  );
  return rows;
}

describe('Registration waitlist', () => {
  beforeEach(async () => {
    await cleanupTestData(TABLES);
    await createTestUser('player@example.com', 'Player', false, USER_ID);

    jest.mocked(auth as unknown as () => Promise<unknown>).mockResolvedValue({ user: { id: USER_ID } });
    jest.mocked(isRegistrationAllowed).mockResolvedValue(true);
    jest.mocked(getSiteConfig).mockResolvedValue({ ...DEFAULT_CONFIG, guaranteedSpots: SPOTS, maxPlayers: 20 });
    jest.mocked(verifyLogin).mockImplementation(async (intra) => ({
      name: intra, intra, verified: true, created_at: '',
    }));
  });

  afterAll(async () => {
    await cleanupTestData(TABLES);
    await closeTestPool();
  });

  it('waitlists players who register after the guaranteed spots are gone', async () => {
    for (const intra of ['p1', 'p2', 'p3', 'p4']) {
      expect((await register(intra)).status).toBe(200);
    }

    expect(await playersInOrder()).toEqual([
      { intra: 'p1', status: 'confirmed', position: null },
      { intra: 'p2', status: 'confirmed', position: null },
      { intra: 'p3', status: 'waitlisted', position: 1 },
      { intra: 'p4', status: 'waitlisted', position: 2 },
    ]);
  });

  it('promotes the first waitlisted player when a confirmed player leaves', async () => {
    for (const intra of ['p1', 'p2', 'p3', 'p4']) await register(intra);

    const notifications = await withClient(async (client) => {
      await client.query("DELETE FROM players WHERE intra = 'p1'");
      return reconcileRegistrationOrder(client, SPOTS);
    });

    expect(notifications).toEqual([
      expect.objectContaining({ type: 'promoted', intra: 'p3', email: 'player@example.com' }),
    ]);
    expect(await playersInOrder()).toEqual([
      { intra: 'p2', status: 'confirmed', position: null },
      { intra: 'p3', status: 'confirmed', position: null },
      { intra: 'p4', status: 'waitlisted', position: 1 },
    ]);
  });

  it('demotes the latest confirmed player when spots are reduced', async () => {
    for (const intra of ['p1', 'p2']) await register(intra);

    const notifications = await withClient((client) => reconcileRegistrationOrder(client, 1));

    expect(notifications).toEqual([
      expect.objectContaining({ type: 'demoted', intra: 'p2', waitlistPosition: 1 }),
    ]);
  });

  it('does not hold a connection during the 42 lookup or config load', async () => {
    // With a single connection, any second checkout inside the transaction would hang
    const { Pool: PgPool } = jest.requireActual<typeof import('pg')>('pg');
    const smallPool = new PgPool({
      connectionString: process.env.TEST_DATABASE_URL,
      ssl: false,
      max: 1,
      connectionTimeoutMillis: 2000,
    });
    mockPool = smallPool;
    const busyDuring: number[] = [];
    const config = { ...DEFAULT_CONFIG, guaranteedSpots: SPOTS, maxPlayers: 20 };
    const recordBusy = () => busyDuring.push(smallPool.totalCount - smallPool.idleCount);
    jest.mocked(getSiteConfig).mockImplementation(async () => {
      recordBusy();
      return config;
    });
    jest.mocked(verifyLogin).mockImplementation(async (intra) => {
      recordBusy();
      return { name: intra, intra, verified: true, created_at: '' };
    });

    try {
      for (const intra of ['p1', 'p2', 'p3']) {
        expect((await register(intra)).status).toBe(200);
      }
      expect(busyDuring.length).toBeGreaterThan(0);
      expect(busyDuring.every((busy) => busy === 0)).toBe(true);
    } finally {
      mockPool = null;
      await smallPool.end();
    }
  });
});

describe('Notification outbox', () => {
  const savedKey = process.env.RESEND_API_KEY;
  const savedFrom = process.env.NOTIFICATION_FROM_EMAIL;
  const notification = {
    type: 'promoted' as const,
    userId: null,
    email: 'player@example.com',
    playerName: 'Player',
    intra: 'p1',
    waitlistPosition: null,
  };

  beforeEach(() => cleanupTestData(TABLES));

  afterEach(() => {
    for (const [key, value] of [['RESEND_API_KEY', savedKey], ['NOTIFICATION_FROM_EMAIL', savedFrom]] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  afterAll(async () => {
    await cleanupTestData(TABLES);
    await closeTestPool();
  });

  it('records a skipped notification when email is not configured', async () => {
    delete process.env.RESEND_API_KEY;
    await sendRegistrationStatusNotifications([notification]);

    const records = await getAllRecords('notification_outbox');
    expect(records).toEqual([expect.objectContaining({ status: 'skipped', sent_at: null })]);
  });

  it('records a sent notification with its send time', async () => {
    process.env.RESEND_API_KEY = 'test-key';
    process.env.NOTIFICATION_FROM_EMAIL = 'club@example.com';
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ id: 'msg-1' })));

    await sendRegistrationStatusNotifications([notification]);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const records = await getAllRecords('notification_outbox');
    expect(records).toEqual([
      expect.objectContaining({ status: 'sent', provider_message_id: 'msg-1', sent_at: expect.any(Date) }),
    ]);
  });
});
