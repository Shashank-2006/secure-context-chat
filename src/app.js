import { createServer } from 'node:http';
import { makeAuth } from './auth.js';
import { makeHistoryCrypto } from './crypto.js';
import { makeModel } from './model.js';

export function makeApp({ env = process.env, tools, model = makeModel(env), auth = makeAuth(env), crypt = makeHistoryCrypto(env.HISTORY_KEY_BASE64) }) {
  async function body(req) {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8192) throw Object.assign(new Error('Too large'), { status: 413 });
    }
    try { return JSON.parse(raw); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
  }
  const send = (res, status, value) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(value));
  };
  return createServer(async (req, res) => {
    try {
      if (req.method === 'POST' && req.url === '/login') {
        const input = await body(req);
        const token = auth.login(input.username, input.password);
        return send(res, token ? 200 : 401, token ? { token } : { error: 'Invalid credentials' });
      }
      if (req.method !== 'POST' || req.url !== '/chat') return send(res, 404, { error: 'Not found' });
      const bearer = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
      const user = auth.verify(bearer);
      if (!user) return send(res, 401, { error: 'Unauthorized' });
      const input = await body(req);
      if (typeof input.question !== 'string' || !input.question.trim() || input.question.length > 1000) return send(res, 400, { error: 'Invalid question' });
      if (!await tools.rateLimit(user)) return send(res, 429, { error: 'Rate limit exceeded' });
      const stored = await tools.history(user);
      const history = stored.map(row => crypt.decrypt(row, user));
      const prior = history.at(-1)?.question;
      const searchQuestion = prior && /\b(it|that|those|they|them|this)\b/i.test(input.question) ? prior : input.question;
      const records = await tools.relevant(user, searchQuestion);
      const answer = await model.answer(input.question, records, history);
      await tools.save(user, crypt.encrypt({ question: input.question, answer }, user));
      return send(res, 200, { answer, recordIds: records.map(r => r.id) });
    } catch (error) {
      const status = error.status === 400 || error.status === 413 ? error.status : 500;
      // Deliberately omit request content, database errors, and model errors from logs.
      console.error(JSON.stringify({ event: 'request_failed', status }));
      return send(res, status, { error: status === 500 ? 'Request failed' : error.message });
    }
  });
}
