# Secure Context Chat: Design

**Purpose.** This small chat app answers questions about business records. Its main job is to give the answer engine only the records the signed-in user may see.

## Users and data

The demo has three users. `sales_a` can see Acme Sales records. `support_a` can see Acme Support records. `admin_b` can see records in the Beta tenant. The source table also contains Acme Finance records, which none of these users can read.

The source data stays in PostgreSQL. The app searches it for each question and takes at most three matching records. It does not copy all records into a second database or search service.

## How one question works

1. The user signs in and receives a signed token that lasts one hour. The chat endpoint verifies the token and gets the user ID from it. A user ID supplied in the request body is ignored.
2. The app connects to PostgreSQL using that user's database role. PostgreSQL row security limits the query to the user's tenant and department.
3. PostgreSQL ranks the matching records. The app fetches at most three permitted records and the user's recent chat history.
4. The app masks common personal identifiers and removes obvious instructions found inside records. The answer engine receives the question, the small set of records, and recent history. It has no database credentials.
5. The app returns an answer and the IDs of the records retrieved. It saves only the question and final answer in the user's encrypted history.

For example, when `sales_a` asks about the Q4 renewal, the app can use the Acme Sales renewal record. It cannot fetch a Support ticket or a Beta renewal, even if the request body asks for another user.

<!-- PAGE BREAK -->

## How access is enforced

Each seeded user has a separate PostgreSQL login. Row security checks the database login, tenant, and department for every record query. The app's request path has no shared all-powerful database login. History and rate-limit rows are also restricted to their owner. These checks happen inside PostgreSQL, so changing a URL or adding a fake `role` field cannot grant access.

## What the app keeps

Chat history contains the question and final answer only. It is encrypted with AES-256-GCM, tied to the user's identity, and expires after 24 hours. A separate cleanup worker deletes expired history every hour. It can call only the cleanup function and cannot read business records.

A PostgreSQL counter allows up to 20 chat requests per user each minute. The app has no cross-user answer cache. It logs a fixed error name and status, without questions, answers, or record text. Passwords and encryption keys are read from an ignored `.env` file in the local demo.

## Answer safety

The default local answer engine selects relevant sentences from permitted records. Retrieved records are treated as untrusted data. The safety pass masks common email addresses, phone numbers, IDs, and long numbers, and drops obvious prompt-injection sentences. Pattern matching cannot catch every sensitive value.

## Checks performed

Service tests check forged tokens, user-scoped history, safe error logs, follow-up questions, PII masking, and prompt-injection handling. Live PostgreSQL tests check tenant and department isolation, blocked access to another user's history, expired-row deletion, and the full HTTP chat flow. The local demo starts successfully with `npm start`.
