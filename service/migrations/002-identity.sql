CREATE TABLE accounts (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE login_challenges (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  code_digest bytea NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);
CREATE INDEX login_challenge_expiry ON login_challenges(expires_at);
CREATE TABLE device_sessions (
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts,
  label text NOT NULL,
  token_digest bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX device_sessions_by_account ON device_sessions(account_id);
CREATE TABLE login_limits (
  scope text PRIMARY KEY,
  started_at timestamptz NOT NULL,
  hits integer NOT NULL
);
