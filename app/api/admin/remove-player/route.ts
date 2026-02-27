import { NextRequest, NextResponse } from 'next/server';
import pool from '../../../../lib/utils/db';
import { logAdminAction } from '../../../../lib/utils/adminLogger';
import { auth } from '../../../../auth';

const VALID_REASONS = ['NOT_READY', 'CANCEL', 'CANCEL_GAME_DAY', 'LATE', 'NO_SHOW', 'NO_BAN'];

const reasonTextMap: Record<string, string> = {
  NOT_READY: "Not ready when booking time starts",
  CANCEL: "Cancel reservation",
  CANCEL_GAME_DAY: "Cancel reservation on game day after 5 PM",
  LATE: "Late > 15 minutes",
  NO_SHOW: "No Show without notice",
  NO_BAN: "Removed without ban",
};

export async function POST(req: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.isAdmin) {
      return NextResponse.json({ error: 'Unauthorized - Admin access required' }, { status: 401 });
    }

    const { intra, reason } = await req.json();

    if (!intra) {
      return NextResponse.json({ error: 'Intra login is required' }, { status: 400 });
    }

    if (!reason || !VALID_REASONS.includes(reason)) {
      return NextResponse.json({ error: 'Valid TIG reason is required' }, { status: 400 });
    }

    const client = await pool.connect();

    try {
      // Get player info before deletion
      const playerResult = await client.query(
        'SELECT name, intra, user_id FROM players WHERE intra = $1',
        [intra]
      );

      if (playerResult.rows.length === 0) {
        return NextResponse.json({ error: 'Player not found' }, { status: 404 });
      }

      const player = playerResult.rows[0];

      // Delete the player
      await client.query('DELETE FROM players WHERE intra = $1', [intra]);

      // If NO_BAN, just remove without banning
      if (reason === 'NO_BAN') {
        await logAdminAction(
          session.user.id,
          'player_removed_by_admin_no_ban',
          player.intra,
          player.name,
          `Admin removed player without ban`
        );

        return NextResponse.json({
          success: true,
          message: `Player ${player.name} removed successfully (no ban applied)`
        }, { status: 200 });
      }

      // Fetch ban durations from settings
      const settingsRes = await client.query(
        'SELECT tig_cancel_days, tig_cancel_gameday_days, tig_late_short_days, tig_late_long_days, tig_noshow_days FROM site_settings WHERE id = 1'
      );
      const s = settingsRes.rows[0];

      const durationMap: Record<string, number> = {
        NOT_READY: s?.tig_late_short_days ?? 4,
        CANCEL: s?.tig_cancel_days ?? 8,
        CANCEL_GAME_DAY: s?.tig_cancel_gameday_days ?? 15,
        LATE: s?.tig_late_long_days ?? 8,
        NO_SHOW: s?.tig_noshow_days ?? 30,
      };

      const banDurationDays = durationMap[reason] ?? 8;
      const bannedUntil = new Date();
      bannedUntil.setDate(bannedUntil.getDate() + banDurationDays);

      const reasonText = reasonTextMap[reason] ?? reason;

      // Add to banned users
      await client.query(
        `INSERT INTO banned_users (id, name, reason, banned_until, user_id)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           reason = EXCLUDED.reason,
           banned_until = EXCLUDED.banned_until,
           user_id = EXCLUDED.user_id`,
        [player.intra, player.name, reasonText, bannedUntil, player.user_id]
      );

      // Log the admin action
      await logAdminAction(
        session.user.id,
        'player_removed_by_admin',
        player.intra,
        player.name,
        `Admin removed player and applied TIG ban: ${reasonText} (${banDurationDays} days)`
      );

      return NextResponse.json({
        success: true,
        message: `Player ${player.name} removed and banned until ${bannedUntil.toLocaleDateString()}`
      }, { status: 200 });

    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error removing player:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
