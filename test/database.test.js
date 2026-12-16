import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';

test('PostgreSQL RLS blocks cross-department, cross-tenant, and foreign history access', { skip: !process.env.DB_URL_SALES_A || !process.env.DB_URL_SUPPORT_A || !process.env.DB_URL_ADMIN_B || !process.env.DB_URL_CLEANUP }, async () => {
  const pools = ['DB_URL_SALES_A', 'DB_URL_SUPPORT_A', 'DB_URL_ADMIN_B', 'DB_URL_CLEANUP'].map(key => new pg.Pool({ connectionString: process.env[key] }));
  try {
    const [sales, support, admin, cleanup] = pools;
    assert.deepEqual((await sales.query('SELECT db_role FROM access_map')).rows, [{ db_role: 'sales_a' }]);
    const salesRows = (await sales.query('SELECT tenant_id, department FROM records')).rows;
    assert.ok(salesRows.length > 0 && salesRows.every(r => r.tenant_id === 'acme' && r.department === 'sales'));
    const supportRows = (await support.query('SELECT tenant_id, department FROM records')).rows;
    assert.ok(supportRows.length > 0 && supportRows.every(r => r.tenant_id === 'acme' && r.department === 'support'));
    const adminRows = (await admin.query('SELECT tenant_id FROM records')).rows;
    assert.ok(adminRows.length > 0 && adminRows.every(r => r.tenant_id === 'beta'));
    const inserted = await sales.query(`INSERT INTO history (owner_role, expires_at, nonce, ciphertext, tag)
      VALUES (current_user, now() + interval '1 hour', $1, $2, $3) RETURNING id`, [Buffer.alloc(12), Buffer.from('secret'), Buffer.alloc(16)]);
    assert.equal((await support.query('SELECT id FROM history WHERE id = $1', [inserted.rows[0].id])).rowCount, 0);
    await assert.rejects(support.query(`INSERT INTO history (owner_role, expires_at, nonce, ciphertext, tag)
      VALUES ('sales_a', now() + interval '1 hour', $1, $2, $3)`, [Buffer.alloc(12), Buffer.from('secret'), Buffer.alloc(16)]));
    await sales.query('DELETE FROM history WHERE id = $1', [inserted.rows[0].id]);
    await assert.rejects(cleanup.query('SELECT * FROM records'));
    await assert.rejects(cleanup.query('SELECT * FROM history'));
    const expired = await sales.query(`INSERT INTO history (owner_role, expires_at, nonce, ciphertext, tag)
      VALUES (current_user, now() - interval '1 minute', $1, $2, $3) RETURNING id`, [Buffer.alloc(12), Buffer.from('expired'), Buffer.alloc(16)]);
    await cleanup.query('SELECT public.cleanup_expired()');
    assert.equal((await sales.query('SELECT id FROM history WHERE id = $1', [expired.rows[0].id])).rowCount, 0);
  } finally { await Promise.all(pools.map(p => p.end())); }
});
