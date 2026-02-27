import { NextRequest, NextResponse } from 'next/server';
import pool from '../../../../lib/utils/db';
import { logAdminAction } from '../../../../lib/utils/adminLogger';
import { auth } from '../../../../auth';

async function getAuthenticatedAdmin(): Promise<{ userId: string; userName: string } | null> {
  const session = await auth();
  if (!session?.user?.isAdmin) return null;
  return {
    userId: session.user.id,
    userName: session.user.name || session.user.email || 'Admin',
  };
}

export async function GET() {
  const client = await pool.connect();
  try {
    const result = await client.query('SELECT * FROM site_settings WHERE id = 1');
    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Settings not found' }, { status: 404 });
    }
    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching settings:', error);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized - Admin access required' }, { status: 401 });
  }

  const client = await pool.connect();
  try {
    const body = await req.json();

    const allowedFields = [
      'game_time',
      'registration_open_hour',
      'registration_close_hour',
      'location',
      'main_list_size',
      'max_players',
      'default_team_size',
      'default_num_teams',
      'game_rules',
      'tig_cancel_days',
      'tig_cancel_gameday_days',
      'tig_late_short_days',
      'tig_late_long_days',
      'tig_noshow_days',
      'announcement_text',
      'announcement_active',
      'registration_closed',
    ];

    const updates: Record<string, unknown> = {};
    for (const field of allowedFields) {
      if (field in body) {
        updates[field] = body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
    }

    const setClauses = Object.keys(updates)
      .map((key, i) => `${key} = $${i + 1}`)
      .join(', ');
    const values = Object.values(updates);
    values.push(admin.userId);
    values.push(new Date());

    await client.query(
      `UPDATE site_settings SET ${setClauses}, updated_by = $${values.length - 1}, updated_at = $${values.length} WHERE id = 1`,
      values
    );

    const changedFields = Object.keys(updates).join(', ');
    await logAdminAction(
      admin.userId,
      'settings_updated',
      undefined,
      undefined,
      `Updated fields: ${changedFields}. Values: ${JSON.stringify(updates)}`
    );

    const result = await client.query('SELECT * FROM site_settings WHERE id = 1');
    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating settings:', error);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  } finally {
    client.release();
  }
}
