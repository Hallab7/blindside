CREATE TABLE practice_occurrences (
  owner_id uuid REFERENCES accounts, series uuid NOT NULL, ordinal integer NOT NULL, label text NOT NULL,
  zone text NOT NULL, wall_time text NOT NULL, instant timestamptz NOT NULL, cancelled boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1,PRIMARY KEY(owner_id,series,ordinal)
);
CREATE TABLE interval_timers (
  owner_id uuid PRIMARY KEY REFERENCES accounts, device_id uuid NOT NULL, revision integer NOT NULL, state text NOT NULL,
  ends_at timestamptz,remaining_ms integer NOT NULL
);
CREATE TABLE timer_commands (
  owner_id uuid REFERENCES accounts, id uuid NOT NULL,device_id uuid NOT NULL,input jsonb NOT NULL,result jsonb NOT NULL,PRIMARY KEY(owner_id,id)
);
CREATE TABLE inbox_actions (
  owner_id uuid REFERENCES accounts,event_key text NOT NULL,read boolean NOT NULL DEFAULT false,snoozed_until timestamptz,PRIMARY KEY(owner_id,event_key)
);
