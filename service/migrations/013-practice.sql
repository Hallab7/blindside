CREATE TABLE lesson_responses (
  lesson_id uuid NOT NULL REFERENCES lessons, account_id uuid NOT NULL REFERENCES accounts,
  status text NOT NULL CHECK(status IN ('accepted','declined')),share boolean NOT NULL DEFAULT false,
  muted boolean NOT NULL DEFAULT false, PRIMARY KEY(lesson_id,account_id)
);
CREATE TABLE coach_messages (
  id uuid PRIMARY KEY, lesson_id uuid NOT NULL REFERENCES lessons, player_id uuid NOT NULL REFERENCES accounts,
  author_id uuid NOT NULL REFERENCES accounts, time_ms integer NOT NULL, body text NOT NULL,
  resolved boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE practice_cues (
  id uuid PRIMARY KEY, player_id uuid NOT NULL REFERENCES accounts, lesson_id uuid REFERENCES lessons,
  instruction text NOT NULL, situation text NOT NULL, exercise text NOT NULL, due_at timestamptz NOT NULL,
  minutes integer NOT NULL CHECK(minutes BETWEEN 1 AND 120), reps integer NOT NULL CHECK(reps BETWEEN 1 AND 200),
  retired boolean NOT NULL DEFAULT false
);
CREATE TABLE field_logs (
  id uuid PRIMARY KEY,cue_id uuid NOT NULL REFERENCES practice_cues, status text NOT NULL,
  note text NOT NULL, session_id uuid REFERENCES sessions, created_at timestamptz NOT NULL DEFAULT now()
);
