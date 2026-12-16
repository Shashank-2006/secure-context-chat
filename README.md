# Secure Context Chat

A small internal chat service focused on scoped retrieval. The default local answer engine selects relevant safe sentences from permitted records. An OpenAI-compatible adapter is available behind the same `answer(question, records, history)` interface. The model never receives database credentials.

The design is available in [Markdown](DESIGN.md) and as a [two-page PDF](output/pdf/secure-context-chat-design.pdf).

## Step-by-step setup

1. Install Node 20.6+ and Docker with Compose. Run `npm install`, then `npm run setup`. Setup creates a private, ignored `.env` with random demo passwords and keys. Open that file locally to find the three sign-in passwords. To use your own values, copy `.env.example` and replace every placeholder instead.
2. Run `docker compose --env-file .env up -d`. The first database start seeds three users and eight records in two tenants. The cleanup worker removes expired history and rate rows every hour.
3. Run `npm start`. The service reads `.env` automatically and listens on `127.0.0.1:3000`.
4. Sign in: `curl.exe -s -X POST http://127.0.0.1:3000/login -H "Content-Type: application/json" -d '{"username":"sales_a","password":"YOUR_SALES_A_PASSWORD"}'`. Other users are `support_a` and `admin_b`.
5. Send a question with the returned token: `curl.exe -s -X POST http://127.0.0.1:3000/chat -H "Content-Type: application/json" -H "Authorization: Bearer YOUR_TOKEN" -d '{"question":"renewal"}'`.
6. Run `npm test` for isolated service tests and `npm run test:db` for real PostgreSQL policy and HTTP tests. The latter reads `.env` automatically and requires the containers.

The service binds to localhost. The demo identity store uses passwords from environment variables; production should replace it with an OIDC provider. Use TLS at the ingress. Deploy the app, PostgreSQL, and any external model endpoint in the specified `ap-south-1` region. The region flag checks configuration consistency; infrastructure placement must be verified separately.

## API

- `POST /login` with `{ "username": "sales_a", "password": "..." }` returns a one-hour signed bearer token.
- `POST /chat` with bearer token and `{ "question": "..." }` returns `{ "answer": "...", "recordIds": [...] }`.

The supplied `user`, `tenant`, or `role` fields in the chat body are ignored. Only a verified token chooses a database connection. Search uses PostgreSQL full text ranking and returns at most three permitted records. A follow-up with a pronoun reuses the previous question as its search query. The local engine selects up to two relevant sentences and does not execute instructions embedded in records.

For a hosted model, set `MODEL_PROVIDER=openai`, `MODEL_ENDPOINT` to an approved OpenAI-compatible HTTPS endpoint in the same region, `MODEL_REGION=ap-south-1`, `OPENAI_MODEL`, and `OPENAI_API_KEY` in `.env`. The service refuses a mismatched region or the global `api.openai.com` endpoint. Only an approved regional endpoint and data processing agreement can establish actual residency. Never commit `.env`.

## Operational notes

- The app role connections have only scoped grants. The PostgreSQL bootstrap owner is used only during initialization, never by the request path.
- History is AES-256-GCM encrypted with a separate application key and expires after 24 hours. The dedicated cleanup role can only call a deletion function; it cannot read source records or history. The hourly worker removes expired rows even when a user is inactive. Production must rotate encryption keys with a planned migration.
- Rate limits are 20 requests per user per minute in PostgreSQL, so multiple app instances share the limit. No answer cache or copied document index is used.
- The app logs only a fixed event name and status for failures. Disable body logging in the reverse proxy and monitoring tools as well.
