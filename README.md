# Secure Context Chat

A small internal chat service focused on scoped retrieval. The default local model returns excerpts from permitted records; an OpenAI adapter is available behind the same `answer(question, records, history)` interface. The model never receives database credentials.

## Step-by-step setup

1. Install Node 20+ and Docker with Compose. Copy `.env.example` to `.env` and replace every placeholder. Set `POSTGRES_PASSWORD` too. Generate the token secret and history key with a secure random generator; the history key must be base64 for exactly 32 bytes. Keep `.env` out of Git.
2. Run `npm install` and `docker compose --env-file .env up -d`. The first database start seeds three users and eight records in two tenants. Database passwords in the three `DB_URL_*` values must match the corresponding `*_DB_PASSWORD` values.
3. Load `.env` into your shell, then run `npm start`. For PowerShell: `Get-Content .env | Where-Object { $_ -match '^[^#=]+=' } | ForEach-Object { $k,$v = $_ -split '=',2; [Environment]::SetEnvironmentVariable($k,$v,'Process') }`.
4. Sign in: `curl.exe -s -X POST http://127.0.0.1:3000/login -H "Content-Type: application/json" -d '{"username":"sales_a","password":"YOUR_SALES_A_PASSWORD"}'`. Other users are `support_a` and `admin_b`.
5. Send a question with the returned token: `curl.exe -s -X POST http://127.0.0.1:3000/chat -H "Content-Type: application/json" -H "Authorization: Bearer YOUR_TOKEN" -d '{"question":"renewal"}'`.
6. Run `npm test`. With the database running and `.env` loaded, `npm run test:db` checks actual PostgreSQL row policies.

The service binds to localhost. The demo identity store uses passwords from environment variables; production should replace it with an OIDC provider. Use TLS at the ingress. Deploy the app, PostgreSQL, and any external model endpoint in the specified `ap-south-1` region; do not enable the external model adapter unless its data processing location meets that requirement.

## API

- `POST /login` with `{ "username": "sales_a", "password": "..." }` returns a one-hour signed bearer token.
- `POST /chat` with bearer token and `{ "question": "..." }` returns `{ "answer": "...", "recordIds": [...] }`.

The supplied `user`, `tenant`, or `role` fields in the chat body are ignored. Only a verified token chooses a database connection. Search uses PostgreSQL full text ranking and returns at most three permitted records. A follow-up with a pronoun reuses the previous question as its search query. The local model is intentionally simple and deterministic. It does not produce a natural language synthesis or follow instructions embedded in records.

## Operational notes

- The app role connections have only scoped grants. The PostgreSQL bootstrap owner is used only during initialization, never by the request path.
- History is AES-256-GCM encrypted with a separate application key and expires after 24 hours. Expired rows are deleted when their owner next chats. Production must add a database maintenance job to remove expired rows for inactive users, and rotate encryption keys with a planned migration.
- Rate limits are 20 requests per user per minute in PostgreSQL, so multiple app instances share the limit. No answer cache or copied document index is used.
- The app logs only a fixed event name and status for failures. Disable body logging in the reverse proxy and monitoring tools as well.
