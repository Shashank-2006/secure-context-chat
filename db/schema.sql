CREATE TABLE access_map (
  db_role name PRIMARY KEY,
  tenant_id text NOT NULL,
  department text,
  is_tenant_admin boolean NOT NULL DEFAULT false
);
INSERT INTO access_map VALUES
  ('sales_a','acme','sales',false),
  ('support_a','acme','support',false),
  ('admin_b','beta',NULL,true);

CREATE TABLE records (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id text NOT NULL,
  department text NOT NULL,
  title text NOT NULL,
  body text NOT NULL
);
INSERT INTO records (tenant_id,department,title,body) VALUES
 ('acme','sales','Q4 renewal','Acme Q4 renewal is pending customer approval. Owner: Sales team.'),
 ('acme','sales','North region pipeline','North region pipeline includes three qualified opportunities.'),
 ('acme','support','Ticket 204','Ticket 204: customer cannot export invoices. Escalated to engineering.'),
 ('acme','support','Support handbook','Support response target is two business days.'),
 ('acme','finance','Budget 2026','Finance budget forecast is confidential to Finance.'),
 ('beta','sales','Beta renewal','Beta tenant renewal closes next month.'),
 ('beta','support','Beta incident','Beta tenant incident has been resolved.'),
 ('beta','finance','Beta budget','Beta finance budget remains under review.');
CREATE INDEX records_search ON records USING gin (to_tsvector('english', title || ' ' || body));

CREATE TABLE history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_role name NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  nonce bytea NOT NULL,
  ciphertext bytea NOT NULL,
  tag bytea NOT NULL
);
CREATE INDEX history_owner_time ON history (owner_role, created_at DESC);

CREATE TABLE rate_windows (
  owner_role name NOT NULL,
  minute_start timestamptz NOT NULL,
  hits integer NOT NULL,
  PRIMARY KEY (owner_role, minute_start)
);

ALTER TABLE records ENABLE ROW LEVEL SECURITY;
ALTER TABLE records FORCE ROW LEVEL SECURITY;
ALTER TABLE access_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE access_map FORCE ROW LEVEL SECURITY;
ALTER TABLE history ENABLE ROW LEVEL SECURITY;
ALTER TABLE history FORCE ROW LEVEL SECURITY;
ALTER TABLE rate_windows ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_windows FORCE ROW LEVEL SECURITY;

CREATE POLICY record_access ON records FOR SELECT USING (
  EXISTS (SELECT 1 FROM access_map a WHERE a.db_role = current_user
    AND a.tenant_id = records.tenant_id
    AND (a.is_tenant_admin OR a.department = records.department))
);
CREATE POLICY own_access_map ON access_map FOR SELECT USING (db_role = current_user);
CREATE POLICY history_access ON history USING (owner_role = current_user)
  WITH CHECK (owner_role = current_user);
CREATE POLICY rate_access ON rate_windows USING (owner_role = current_user)
  WITH CHECK (owner_role = current_user);

CREATE FUNCTION public.cleanup_expired() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  DELETE FROM public.history WHERE expires_at <= now();
  DELETE FROM public.rate_windows WHERE minute_start < now() - interval '2 minutes';
$$;
REVOKE ALL ON FUNCTION public.cleanup_expired() FROM PUBLIC;

GRANT CONNECT ON DATABASE context_chat TO sales_a, support_a, admin_b;
GRANT USAGE ON SCHEMA public TO sales_a, support_a, admin_b;
GRANT SELECT ON access_map, records TO sales_a, support_a, admin_b;
GRANT SELECT, INSERT, DELETE ON history TO sales_a, support_a, admin_b;
GRANT SELECT, INSERT, UPDATE, DELETE ON rate_windows TO sales_a, support_a, admin_b;
GRANT USAGE ON SEQUENCE history_id_seq TO sales_a, support_a, admin_b;
GRANT CONNECT ON DATABASE context_chat TO cleanup_role;
GRANT USAGE ON SCHEMA public TO cleanup_role;
GRANT EXECUTE ON FUNCTION public.cleanup_expired() TO cleanup_role;
