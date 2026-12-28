CREATE TABLE lessons (
  id uuid PRIMARY KEY, family_id uuid NOT NULL, version integer NOT NULL, author_id uuid NOT NULL REFERENCES accounts,
  source_id uuid NOT NULL, team_review_id uuid REFERENCES team_reviews, source_b uuid, map_id uuid REFERENCES angle_maps,
  command jsonb NOT NULL, question text NOT NULL, options jsonb NOT NULL, outcome text NOT NULL,
  approach bytea NOT NULL, reveal bytea NOT NULL, angle_b bytea, UNIQUE(family_id,version)
);
CREATE TABLE lesson_attempts (
  lesson_id uuid NOT NULL REFERENCES lessons, account_id uuid NOT NULL REFERENCES accounts,
  id uuid NOT NULL UNIQUE, command jsonb NOT NULL, rehearsal boolean NOT NULL,
  response_at timestamptz NOT NULL DEFAULT now(), reflection text NOT NULL DEFAULT '', revealed_skip boolean NOT NULL DEFAULT false, PRIMARY KEY(lesson_id,account_id)
);
CREATE TABLE lesson_drawings (
  id uuid PRIMARY KEY, lesson_id uuid NOT NULL REFERENCES lessons, account_id uuid NOT NULL REFERENCES accounts,
  angle text NOT NULL, time_ms integer NOT NULL, points jsonb NOT NULL, note text NOT NULL
);
CREATE INDEX owned_lessons ON lessons(author_id);
