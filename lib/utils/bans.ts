import type { Pool, PoolClient } from 'pg';

export interface ActiveBan {
  reason: string;
  banned_until: Date;
}

/**
 * Finds an active ban that stops an account from registering anyone. It applies when:
 * - the banned player's 42 login belongs to this account,
 * - this account registered the banned player under its own name (covers Google/GitHub
 *   accounts, which have no 42 login), or
 * - an admin chose to ban the registrant as well.
 * Registering someone else who gets banned does not count.
 */
export async function findAccountBan(
  db: Pick<Pool | PoolClient, 'query'>,
  userId: string
): Promise<ActiveBan | null> {
  const { rows } = await db.query(
    `SELECT b.reason, b.banned_until
     FROM banned_users b
     JOIN users u ON u.id = $1
     WHERE b.banned_until > NOW()
       AND (
         LOWER(b.id) = LOWER(u.intra_login)
         OR (b.user_id = u.id AND (b.registrant_banned OR LOWER(TRIM(b.name)) = LOWER(TRIM(u.name))))
       )
     ORDER BY b.banned_until DESC
     LIMIT 1`,
    [userId]
  );
  return rows[0] ?? null;
}

/** Saves a ban. If the player already has an active ban that ends later, that one is kept. */
export async function saveBanKeepingLonger(
  client: PoolClient,
  ban: {
    intra: string;
    name: string;
    reason: string;
    bannedUntil: Date;
    userId: string | null;
    registrantBanned: boolean;
  }
): Promise<{ reason: string; bannedUntil: Date; keptExisting: boolean; registrantBanned: boolean }> {
  const { rows } = await client.query(
    `INSERT INTO banned_users (id, name, reason, banned_until, user_id, registrant_banned)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       reason = CASE WHEN banned_users.banned_until > EXCLUDED.banned_until THEN banned_users.reason ELSE EXCLUDED.reason END,
       banned_at = CASE WHEN banned_users.banned_until > EXCLUDED.banned_until THEN banned_users.banned_at ELSE NOW() END,
       banned_until = GREATEST(banned_users.banned_until, EXCLUDED.banned_until),
       user_id = EXCLUDED.user_id,
       registrant_banned = EXCLUDED.registrant_banned
         OR (banned_users.registrant_banned AND banned_users.banned_until > NOW())
     RETURNING reason, banned_until, registrant_banned`,
    [ban.intra, ban.name, ban.reason, ban.bannedUntil, ban.userId, ban.registrantBanned]
  );
  const saved = rows[0];
  return {
    reason: saved.reason,
    bannedUntil: saved.banned_until,
    keptExisting: saved.banned_until.getTime() > ban.bannedUntil.getTime(),
    registrantBanned: saved.registrant_banned,
  };
}
