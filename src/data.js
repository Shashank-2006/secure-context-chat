import pg from 'pg';
import { USERS } from './auth.js';

export function makeDataTools(env = process.env, Pool = pg.Pool) {
  const pools = new Map();
  for (const [user, config] of Object.entries(USERS)) {
    const pool = new Pool({ connectionString: env[config.dbEnv], max: 5, application_name: 'context-chat', idleTimeoutMillis: 30000 });
    pools.set(user, pool);
  }
  async function queryAs(user, sql, args = []) {
    const pool = pools.get(user);
    if (!pool) throw new Error('Unknown user');
    const client = await pool.connect();
    try {
      const role = await client.query('SELECT current_user AS role');
      if (role.rows[0].role !== user) throw new Error('Database role mismatch');
      return await client.query(sql, args);
    } finally { client.release(); }
  }
  return {
    async relevant(user, question) {
      const result = await queryAs(user, `SELECT id, title, body FROM records
        WHERE to_tsvector('english', title || ' ' || body) @@ websearch_to_tsquery('english', $1)
        ORDER BY ts_rank(to_tsvector('english', title || ' ' || body), websearch_to_tsquery('english', $1)) DESC, id
        LIMIT 3`, [question]);
      return result.rows;
    },
    async history(user) {
      await queryAs(user, 'DELETE FROM history WHERE expires_at <= now()');
      return (await queryAs(user, `SELECT nonce, ciphertext, tag FROM history
        WHERE expires_at > now() ORDER BY created_at DESC, id DESC LIMIT 6`)).rows.reverse();
    },
    async save(user, encrypted) {
      await queryAs(user, `INSERT INTO history (owner_role, expires_at, nonce, ciphertext, tag)
        VALUES (current_user, now() + interval '24 hours', $1, $2, $3)`, [encrypted.nonce, encrypted.ciphertext, encrypted.tag]);
    },
    async rateLimit(user) {
      const result = await queryAs(user, `INSERT INTO rate_windows (owner_role, minute_start, hits)
        VALUES (current_user, date_trunc('minute', now()), 1)
        ON CONFLICT (owner_role, minute_start) DO UPDATE SET hits = rate_windows.hits + 1
        RETURNING hits`);
      await queryAs(user, `DELETE FROM rate_windows WHERE minute_start < now() - interval '2 minutes'`);
      return result.rows[0].hits <= 20;
    },
    async close() { await Promise.all([...pools.values()].map(pool => pool.end())); }
  };
}
