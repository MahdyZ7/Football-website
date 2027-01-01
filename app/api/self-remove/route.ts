import { NextRequest, NextResponse } from "next/server";
import pool from "../../../lib/utils/db";
import { auth } from "../../../auth";
import { logAdminAction } from "../../../lib/utils/adminLogger";
import { calculateCancelBanDurationAsync } from "../../../lib/utils/TIG_list";
import { saveBanKeepingLonger } from "../../../lib/utils/bans";
import { getSiteConfig } from "../../../lib/config/server";
import { recordReliabilityEvent } from "../../../lib/utils/playerHistory";
import { sendRegistrationStatusNotifications } from "../../../lib/utils/notifications";
import {
  acquireRegistrationLock,
  reconcileRegistrationOrder,
  RegistrationStatusNotification,
} from "../../../lib/utils/waitlist";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const json = await req.json();
    const { reason, intra } = json;

    if (!intra || typeof intra !== 'string' || intra.trim().length === 0 || intra.length > 50) {
      return NextResponse.json({ error: "Intra login is required" }, { status: 400 });
    }

    // Load config before taking a connection and the registration lock
    const config = await getSiteConfig();
    const banDurationDays = await calculateCancelBanDurationAsync();

    const client = await pool.connect();
    let statusNotifications: RegistrationStatusNotification[] = [];
    let log: { action: string; playerName: string; details: string };
    let responseBody: { success: true; message: string; bannedUntil?: string };

    try {
      await client.query('BEGIN');
      await acquireRegistrationLock(client);

      // Check if the player exists and belongs to the current user
      const playerCheck = await client.query(
        "SELECT name, intra, user_id, created_at, registration_status FROM players WHERE intra = $1 FOR UPDATE",
        [intra]
      );

      if (playerCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: "Registration not found" }, { status: 404 });
      }

      const player = playerCheck.rows[0];

      // Allow self-removal only (user removing their own registration)
      if (player.user_id !== session.user.id) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: "You can only remove your own registration" }, { status: 403 });
      }

      // Check if within grace period for no-ban removal
      const registrationTime = new Date(player.created_at);
      const now = new Date();
      const minutesSinceRegistration = (now.getTime() - registrationTime.getTime()) / (1000 * 60);

      if (!reason && minutesSinceRegistration <= config.gracePeriodMinutes) {
        // No-ban removal within grace period
        await client.query("DELETE FROM players WHERE intra = $1", [intra]);
        statusNotifications = await reconcileRegistrationOrder(client, config.guaranteedSpots);
        await recordReliabilityEvent(client, {
          intra,
          userId: session.user.id,
          eventType: 'self_cancel',
          reason: `Removed during ${config.gracePeriodMinutes}-minute grace period`,
        });

        await client.query('COMMIT');

        log = {
          action: 'self_remove_no_ban',
          playerName: player.name,
          details: `Self-removed within ${config.gracePeriodMinutes}-minute grace period (no ban applied)`,
        };
        responseBody = {
          success: true,
          message: `Registration removed successfully (no ban applied - within ${config.gracePeriodMinutes}-minute grace period)`,
        };
      } else {
        // Validate reason is provided for ban removal
        if (!reason) {
          await client.query('ROLLBACK');
          return NextResponse.json({ error: `Removal reason is required after ${config.gracePeriodMinutes}-minute grace period` }, { status: 400 });
        }

        // Validate reason
        const validReasons = ['CANCEL'];
        if (!validReasons.includes(reason)) {
          await client.query('ROLLBACK');
          return NextResponse.json({ error: "Invalid removal reason for self-removal" }, { status: 400 });
        }

        // Calculate ban duration based on timing
        const bannedUntil = new Date();
        bannedUntil.setDate(bannedUntil.getDate() + banDurationDays);

        // Determine reason text based on when cancellation happened
        const reasonText = banDurationDays === config.banDurations.CANCEL_GAME_DAY
          ? `Cancel reservation on game day after ${config.gameDayBanThresholdHour}:00`
          : "Cancel reservation";

        // Remove player from registered list
        await client.query("DELETE FROM players WHERE intra = $1", [intra]);
        statusNotifications = await reconcileRegistrationOrder(client, config.guaranteedSpots);

        // Add to banned users
        const ban = await saveBanKeepingLonger(client, {
          intra,
          name: player.name,
          reason: reasonText,
          bannedUntil,
          userId: session.user.id,
          registrantBanned: false,
        });

        await recordReliabilityEvent(client, {
          intra,
          userId: session.user.id,
          eventType: 'self_cancel',
          reason: reasonText,
          relatedBanUntil: ban.bannedUntil,
        });
        await recordReliabilityEvent(client, {
          intra,
          userId: session.user.id,
          eventType: 'ban_applied',
          reason: reasonText,
          relatedBanUntil: ban.bannedUntil,
        });

        await client.query('COMMIT');

        log = {
          action: 'self_remove',
          playerName: player.name,
          details: `Self-removed and auto-banned: ${reasonText} (${banDurationDays} days)${ban.keptExisting ? '. Existing longer ban kept' : ''}`,
        };
        responseBody = {
          success: true,
          message: `Registration removed. You are banned until ${ban.bannedUntil.toLocaleDateString()}`,
          bannedUntil: ban.bannedUntil.toISOString()
        };
      }
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    // These use the pool, so run them after releasing our own connection
    await logAdminAction(session.user.id, log.action, intra, log.playerName, log.details);
    await sendRegistrationStatusNotifications(statusNotifications);

    return NextResponse.json(responseBody, { status: 200 });
  } catch (error) {
    console.error("Error in self-removal:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
