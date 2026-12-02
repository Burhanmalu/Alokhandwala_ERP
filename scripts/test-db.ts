import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is required to run test-db.');
}

async function testConnection() {
  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });

  try {
    const res = await pool.query('SELECT NOW() as current_time, version();');
    console.log('Successfully connected to Neon PostgreSQL!');
    console.log('Current Database Time:', res.rows[0].current_time);
    console.log('PostgreSQL Version:', res.rows[0].version);
  } catch (err: any) {
    console.error('Neon Connection Error:', err.message);
  } finally {
    await pool.end();
  }
}

testConnection();
