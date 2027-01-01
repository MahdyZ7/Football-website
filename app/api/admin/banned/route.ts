
import { NextRequest, NextResponse } from 'next/server';
import pool from '../../../../lib/utils/db';
import { auth } from '../../../../auth';

async function getAuthenticatedAdmin(_req: NextRequest): Promise<{ userId: string; userName: string } | null> {
  const session = await auth();

  if (!session?.user || !session.user.isAdmin) {
    return null;
  }

  return {
    userId: session.user.id,
    userName: session.user.name || session.user.email || 'Admin'
  };
}

export async function GET(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(req);

  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized - Admin access required' }, { status: 401 });
  }

  try {
    const { rows } = await pool.query(`
      SELECT b.id AS intra, b.name, b.reason, b.banned_at, b.banned_until, b.user_id, b.registrant_banned,
             CASE WHEN u.id IS NULL THEN NULL
                  ELSE json_build_object('name', u.name, 'email', u.email)
             END AS registered_by
      FROM banned_users b
      LEFT JOIN users u ON u.id = b.user_id
      ORDER BY b.banned_at DESC
    `);
    return NextResponse.json(rows, { status: 200 });
  } catch (error) {
    console.error('Error fetching banned users:', error);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }
}
