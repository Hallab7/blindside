CREATE TABLE preparation_settings (
  owner_id uuid PRIMARY KEY REFERENCES accounts, enabled boolean NOT NULL, runtime text NOT NULL,
  next_run timestamptz NOT NULL, revision bigint NOT NULL DEFAULT 1, lease_until timestamptz,
  lease uuid, last_run timestamptz, state text NOT NULL DEFAULT 'scheduled', selected uuid[] NOT NULL DEFAULT '{}'
);
CREATE TABLE preparation_dismissals (
  owner_id uuid REFERENCES accounts, lesson_id uuid REFERENCES lessons, PRIMARY KEY(owner_id,lesson_id)
);
CREATE TABLE remembered_cues (
  owner_id uuid REFERENCES accounts, cue_id uuid REFERENCES practice_cues, expires_at timestamptz NOT NULL,
  PRIMARY KEY(owner_id,cue_id)
);
