import { NextRequest, NextResponse } from 'next/server';
import pool from '../../../../../../lib/utils/db';
import { logAdminAction } from '../../../../../../lib/utils/adminLogger';
import { auth } from '../../../../../../auth';

async function getAuthenticatedAdmin(): Promise<{ userId: string; userName: string } | null> {
  const session = await auth();
  if (!session?.user?.isAdmin) return null;
  return {
    userId: session.user.id,
    userName: session.user.name || session.user.email || 'Admin',
  };
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized - Admin access required' }, { status: 401 });
  }

  const { id } = await params;
  const restoreId = parseInt(id, 10);
  if (isNaN(restoreId)) {
    return NextResponse.json({ error: 'Invalid restore point ID' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const rpResult = await client.query(
      'SELECT * FROM settings_restore_points WHERE id = $1',
      [restoreId]
    );

    if (rpResult.rows.length === 0) {
      return NextResponse.json({ error: 'Restore point not found' }, { status: 404 });
    }

    const restorePoint = rpResult.rows[0];
    const snapshot = restorePoint.snapshot;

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
      if (field in snapshot) {
        updates[field] = snapshot[field];
      }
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

    await logAdminAction(
      admin.userId,
      'settings_restored',
      undefined,
      undefined,
      `Restored settings from restore point #${restoreId}: "${restorePoint.label}" (created by ${restorePoint.created_by})`
    );

    const result = await client.query('SELECT * FROM site_settings WHERE id = 1');
    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error('Error restoring settings:', error);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized - Admin access required' }, { status: 401 });
  }

  const { id } = await params;
  const restoreId = parseInt(id, 10);
  if (isNaN(restoreId)) {
    return NextResponse.json({ error: 'Invalid restore point ID' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const rpResult = await client.query(
      'SELECT label FROM settings_restore_points WHERE id = $1',
      [restoreId]
    );

    if (rpResult.rows.length === 0) {
      return NextResponse.json({ error: 'Restore point not found' }, { status: 404 });
    }

    const label = rpResult.rows[0].label;

    await client.query('DELETE FROM settings_restore_points WHERE id = $1', [restoreId]);

    await logAdminAction(
      admin.userId,
      'restore_point_deleted',
      undefined,
      undefined,
      `Deleted restore point #${restoreId}: "${label}"`
    );

    return NextResponse.json({ message: 'Restore point deleted successfully' });
  } catch (error) {
    console.error('Error deleting restore point:', error);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  } finally {
    client.release();
  }
}
