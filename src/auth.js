import { createHmac, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';

export const USERS = Object.freeze({
  sales_a: { passwordEnv: 'SALES_A_PASSWORD', dbEnv: 'DB_URL_SALES_A' },
  support_a: { passwordEnv: 'SUPPORT_A_PASSWORD', dbEnv: 'DB_URL_SUPPORT_A' },
  admin_b: { passwordEnv: 'ADMIN_B_PASSWORD', dbEnv: 'DB_URL_ADMIN_B' }
});

const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const mac = (input, secret) => createHmac('sha256', secret).update(input).digest('base64url');

export function makeAuth(env = process.env, now = Date.now) {
  const secret = env.TOKEN_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error('TOKEN_SECRET must contain at least 32 bytes');
  for (const user of Object.values(USERS)) {
    if (!env[user.passwordEnv] || !env[user.dbEnv]) throw new Error('Missing user configuration');
  }
  function login(username, password) {
    const user = USERS[username];
    if (!user || typeof password !== 'string') return null;
    const a = scryptSync(password, 'context-chat-demo', 32);
    const b = scryptSync(env[user.passwordEnv], 'context-chat-demo', 32);
    if (!timingSafeEqual(a, b)) return null;
    const header = encode({ alg: 'HS256', typ: 'JWT' });
    const payload = encode({ sub: username, exp: Math.floor(now() / 1000) + 3600, jti: randomUUID() });
    return `${header}.${payload}.${mac(`${header}.${payload}`, secret)}`;
  }
  function verify(token) {
    if (typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const expected = Buffer.from(mac(`${parts[0]}.${parts[1]}`, secret));
    const actual = Buffer.from(parts[2]);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    try {
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
      if (header.alg !== 'HS256' || header.typ !== 'JWT') return null;
      if (!Object.hasOwn(USERS, payload.sub) || !Number.isInteger(payload.exp) || payload.exp <= now() / 1000) return null;
      return payload.sub;
    } catch { return null; }
  }
  return { login, verify };
}
