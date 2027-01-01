/**
 * Tests for /api/cron/reset-players route
 * @jest-environment node
 */

import { GET } from '@/app/api/cron/reset-players/route';

const call = (authorization?: string) =>
  GET(new Request('http://localhost/api/cron/reset-players', {
    headers: authorization ? { authorization } : {},
  }) as never);

describe('/api/cron/reset-players', () => {
  const savedSecret = process.env.CRON_SECRET;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.CRON_SECRET = 'cron-secret';
    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 200 })
    );
  });

  afterEach(() => {
    if (savedSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = savedSecret;
  });

  it('rejects "Bearer undefined" when CRON_SECRET is not set', async () => {
    delete process.env.CRON_SECRET;
    expect((await call('Bearer undefined')).status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects a wrong or missing secret', async () => {
    expect((await call('Bearer wrong')).status).toBe(401);
    expect((await call()).status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('resets the list with the correct secret', async () => {
    expect((await call('Bearer cron-secret')).status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('reports failure when the reset fails', async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ error: 'Operation failed' }), { status: 500 }));
    expect((await call('Bearer cron-secret')).status).toBe(500);
  });
});
