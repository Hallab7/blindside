CREATE TABLE review_jobs (
  id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES accounts, source_id uuid NOT NULL,
  state text NOT NULL CHECK(state IN ('queued','running','ready','blocked','failed')),
  lease uuid, lease_until timestamptz, version uuid, frame_count bigint, time_base text,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(owner_id,source_id)
);
CREATE INDEX review_jobs_pending ON review_jobs(state,created_at);
