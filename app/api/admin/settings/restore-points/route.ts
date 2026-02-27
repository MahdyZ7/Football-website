import { NextRequest, NextResponse } from 'next/server';
import pool from '../../../../../lib/utils/db';
import { logAdminAction } from '../../../../../lib/utils/adminLogger';
import { auth } from '../../../../../auth';

async function getAuthenticatedAdmin(): Promise<{ userId: string; userName: string } | null> {
  const session = await auth();
  if (!session?.user?.isAdmin) return null;
  return {
    userId: session.user.id,
    userName: session.user.name || session.user.email || 'Admin',
  };
}

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized - Admin access required' }, { status: 401 });
  }

  const client = await pool.connect();
  try {
    const result = await client.query(
      'SELECT * FROM settings_restore_points ORDER BY created_at DESC'
    );
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Error fetching restore points:', error);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized - Admin access required' }, { status: 401 });
  }

  const client = await pool.connect();
  try {
    const { label } = await req.json();

    if (!label || typeof label !== 'string' || label.trim().length === 0) {
      return NextResponse.json({ error: 'Label is required' }, { status: 400 });
    }

    const settingsResult = await client.query('SELECT * FROM site_settings WHERE id = 1');
    if (settingsResult.rows.length === 0) {
      return NextResponse.json({ error: 'No settings found to snapshot' }, { status: 404 });
    }

    const snapshot = settingsResult.rows[0];

    const insertResult = await client.query(
      `INSERT INTO settings_restore_points (label, snapshot, created_by)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [label.trim(), JSON.stringify(snapshot), admin.userName]
    );

    await logAdminAction(
      admin.userId,
      'restore_point_created',
      undefined,
      undefined,
      `Created restore point: "${label.trim()}"`
    );

    return NextResponse.json(insertResult.rows[0], { status: 201 });
  } catch (error) {
    console.error('Error creating restore point:', error);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  } finally {
    client.release();
  }
}
