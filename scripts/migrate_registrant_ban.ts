import { Pool } from 'pg';
import * as dotenv from 'dotenv';

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : undefined
});

async function migrateRegistrantBan() {
  const client = await pool.connect();

  try {
    console.log('Starting registrant ban migration...\n');

    await client.query('BEGIN');

    console.log('Adding registrant_banned column to banned_users table...');
    await client.query(`
      ALTER TABLE banned_users ADD COLUMN IF NOT EXISTS registrant_banned BOOLEAN NOT NULL DEFAULT FALSE
    `);
    console.log('  ✓ registrant_banned column added\n');

    console.log('Adding intra_login column to users table...');
    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS intra_login VARCHAR(255)
    `);
    // 42 school emails are <login>@student.42<campus>; other accounts are filled in at their next 42 sign-in
    const backfill = await client.query(`
      UPDATE users u
      SET intra_login = LOWER(SPLIT_PART(u.email, '@', 1))
      FROM accounts a
      WHERE a."userId" = u.id
        AND a.provider = '42-school'
        AND u.intra_login IS NULL
        AND u.email ~* '@(student\\.)?42[a-z]*\\.[a-z.]+$'
    `);
    console.log(`  ✓ intra_login column added, ${backfill.rowCount} existing account(s) filled in\n`);

    await client.query('COMMIT');
    console.log('Registrant ban migration completed successfully!');

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrateRegistrantBan();
