CREATE TABLE scheduled_recipients (
  owner_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  series uuid NOT NULL,
  author_tenure uuid NOT NULL REFERENCES team_memberships(tenure_id) ON DELETE CASCADE,
  recipient_tenure uuid NOT NULL REFERENCES team_memberships(tenure_id) ON DELETE CASCADE,
  PRIMARY KEY (owner_id, series, recipient_tenure)
);
CREATE INDEX schedules_by_recipient ON scheduled_recipients(recipient_tenure);
