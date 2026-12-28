ALTER TABLE review_jobs ADD COLUMN duration_ms integer;
CREATE TABLE angle_maps (
  id uuid PRIMARY KEY, session_id uuid NOT NULL REFERENCES sessions, period_id uuid NOT NULL REFERENCES match_periods,
  source_a uuid NOT NULL,source_b uuid NOT NULL,revision integer NOT NULL,
  command jsonb NOT NULL,result jsonb NOT NULL, UNIQUE(period_id,source_a,source_b,revision)
);
