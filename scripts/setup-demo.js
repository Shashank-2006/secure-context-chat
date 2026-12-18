import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const password = () => randomBytes(24).toString('base64url');
const dbPasswords = {
  sales_a: password(), support_a: password(), admin_b: password(), cleanup_role: password()
};
const url = role => `postgres://${role}:${encodeURIComponent(dbPasswords[role])}@localhost:5432/context_chat`;
const values = {
  PORT: '3000', REGION: 'ap-south-1',
  TOKEN_SECRET: randomBytes(48).toString('base64url'),
  HISTORY_KEY_BASE64: randomBytes(32).toString('base64'),
  POSTGRES_PASSWORD: password(),
  SALES_A_PASSWORD: password(), SUPPORT_A_PASSWORD: password(), ADMIN_B_PASSWORD: password(),
  SALES_A_DB_PASSWORD: dbPasswords.sales_a,
  SUPPORT_A_DB_PASSWORD: dbPasswords.support_a,
  ADMIN_B_DB_PASSWORD: dbPasswords.admin_b,
  CLEANUP_DB_PASSWORD: dbPasswords.cleanup_role,
  DB_URL_SALES_A: url('sales_a'), DB_URL_SUPPORT_A: url('support_a'),
  DB_URL_ADMIN_B: url('admin_b'), DB_URL_CLEANUP: url('cleanup_role'),
  MODEL_PROVIDER: 'local'
};
try {
  writeFileSync('.env', Object.entries(values).map(([key, value]) => `${key}=${value}`).join('\n') + '\n', { flag: 'wx', mode: 0o600 });
  process.stdout.write('Created .env with demo credentials. Keep this file private.\n');
} catch (error) {
  if (error.code === 'EEXIST') {
    process.stderr.write('.env already exists; setup did not replace it.\n');
    process.exitCode = 1;
  } else throw error;
}
