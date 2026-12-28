CREATE TABLE reviewer_exercise (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),lesson_id uuid NOT NULL REFERENCES lessons ON DELETE CASCADE
);
CREATE TABLE reviewer_guests (
  account_id uuid PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,lesson_id uuid NOT NULL REFERENCES lessons ON DELETE CASCADE,expires_at timestamptz NOT NULL
);
