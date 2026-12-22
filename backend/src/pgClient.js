/**
 * PostgreSQL client for the self-hosted database tier (Docker Compose / Kubernetes).
 *
 * Enabled only when DB_HOST is set, so local dev that relies on Supabase alone keeps working.
 * In Kubernetes DB_HOST=postgres-service (ClusterIP Service in front of the Postgres pod).
 */
import pg from 'pg';

const { Pool } = pg;

export const pgEnabled = Boolean(process.env.DB_HOST);

export const pool = pgEnabled
  ? new Pool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 5432),
      user: process.env.DB_USER || 'appuser',
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || 'appdb',
      max: 5,
      connectionTimeoutMillis: 3000,
      idleTimeoutMillis: 30000,
    })
  : null;

// Prevent an idle-client error (e.g. DB pod restart) from crashing the process
pool?.on('error', (err) => console.warn('⚠️ PostgreSQL pool error:', err.message));

/** Returns true / false, or null when the Postgres tier is not configured. */
export async function testPostgresConnection() {
  if (!pool) return null;
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (err) {
    console.warn('⚠️ PostgreSQL connection error:', err.message);
    return false;
  }
}

/** Details about the connected database, used by GET /api/db/status. */
export async function getPostgresStatus() {
  const { rows } = await pool.query(
    `SELECT current_database() AS database,
            current_user       AS "user",
            split_part(version(), ' ', 2) AS version,
            inet_server_addr()::text AS server_ip,
            now() AS server_time`
  );

  let demoRows = null;
  const exists = await pool.query(`SELECT to_regclass('public.volume_demo') IS NOT NULL AS ok`);
  if (exists.rows[0].ok) {
    const r = await pool.query('SELECT id, note, created_at FROM volume_demo ORDER BY id');
    demoRows = r.rows;
  }

  return { ...rows[0], volume_demo: demoRows };
}
