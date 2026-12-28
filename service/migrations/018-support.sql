CREATE TABLE support_cases (
  id uuid PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now(),kind text NOT NULL,
  reference text NOT NULL,description text NOT NULL,reply_to text NOT NULL,state text NOT NULL DEFAULT 'open',
  resolution text NOT NULL DEFAULT '',resolved_at timestamptz
);
CREATE INDEX support_queue ON support_cases(state,created_at);
