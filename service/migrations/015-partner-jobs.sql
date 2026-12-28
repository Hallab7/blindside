CREATE TABLE partner_jobs (
  owner_id uuid REFERENCES accounts, id uuid NOT NULL, provider text NOT NULL, binding text NOT NULL,
  state text NOT NULL, result jsonb, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner_id,id)
);
