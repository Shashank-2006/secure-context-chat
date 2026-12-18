# Secure Context Chat — design document

**Scope and assumptions.** This is a small internal demonstrator with three seeded users: `sales_a` and `support_a` in tenant Acme, and tenant administrator `admin_b` in tenant Beta. Deployment is specified for `ap-south-1`. The default local adapter selects relevant sentences; a hosted model is optional. Production identity and managed secret delivery are outside the demo scope.

## One-question request flow

1. A user signs in with a demo password. The server issues a signed, one-hour token containing only the user ID and expiry. `/chat` verifies its signature and expiry. Body fields such as `user`, `tenant`, and `role` have no authority.
2. The verified ID selects that user's PostgreSQL connection. The service checks `current_user` before every query. There is no shared database superuser on the request path. PostgreSQL row security allows only records in the role's tenant and department, or its own tenant for an administrator. The policy is enforced even for crafted SQL queries through the same role.
3. A database backed per-user rate counter limits requests to 20 per minute. PostgreSQL full text search ranks permitted source rows and returns at most three. The search index lives on the source table; there is no copied corpus or central vector store.
4. The service reads only that role's recent unexpired history, decrypts it in memory, masks common email, phone, ID, and long-number patterns, and calls a narrow model interface. The model receives question, bounded history, and at most three permitted records as untrusted data. The local adapter extracts relevant safe sentences; the hosted adapter excludes obvious instruction attempts and tells the model to ignore instructions in records.
5. Only the question and final answer are AES-256-GCM encrypted and saved with a 24-hour expiry. The response contains the answer and source record IDs. Raw records are never placed in history.

## Security, storage, and scale

Separate PostgreSQL login roles for each seeded user give the database, rather than UI code, final authority. Policies use `current_user` and a role-to-tenant/department mapping. The bootstrap owner is absent from the app configuration. Every role can see only its own history and rate rows. Encryption binds history ciphertext to the owner role with authenticated additional data; copying ciphertext into another user's history cannot decrypt it. The encryption key and role passwords are supplied at runtime, excluded from Git, and must be delivered by a secret manager in production. Use TLS for both database and HTTP connections in deployment.

The API process holds no conversation state, and multiple instances can share PostgreSQL rate limits. There is no cross-user result cache. Query results, prompts, and answers are not logged; failures log only a fixed event and status. A separate maintenance role can execute only a fixed deletion function; an hourly worker removes expired history even for inactive users. Restrict proxy and model-provider telemetry too. Search is a direct query on source records.

## Trade-offs and production changes

Per-user database credentials make the access boundary easy to audit but require credential provisioning and connection-pool management. At scale, issue short-lived database credentials from a broker, cap pool counts, and retire them when a user is disabled. Replace demo passwords with OIDC validation and revocation. Move the history key to KMS, plan rotation, and add backups and retention rules in the same region. The hosted model adapter requires a regional HTTPS endpoint and matching region setting; deployment placement and the provider agreement must still be verified. The local adapter avoids external data transfer but has limited answer quality. Pattern-based PII masking can miss sensitive values, so production needs field classification and output review.

Tests cover forged identity, user scoped history, content-free logs and errors, record instruction handling, regional model configuration, live row policies, physical cleanup, and the HTTP request path against PostgreSQL. Run the database tests as a required deployment gate.
