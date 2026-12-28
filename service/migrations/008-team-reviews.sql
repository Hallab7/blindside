CREATE TABLE team_reviews (
  id uuid PRIMARY KEY, team_id uuid NOT NULL REFERENCES team_workspaces,
  owner_id uuid NOT NULL REFERENCES accounts, source_id uuid NOT NULL REFERENCES session_sources,
  operation_id uuid NOT NULL, title text NOT NULL, terms jsonb NOT NULL, expires_at timestamptz NOT NULL,
  movie bytea, withdrawn boolean NOT NULL DEFAULT false,
  UNIQUE(owner_id,operation_id)
);
CREATE TABLE team_review_recipients (
  review_id uuid NOT NULL REFERENCES team_reviews,
  tenure_id uuid NOT NULL, account_id uuid NOT NULL REFERENCES accounts,
  PRIMARY KEY(review_id,account_id)
);
CREATE INDEX review_recipient_account ON team_review_recipients(account_id);
CREATE VIEW available_team_reviews AS
 SELECT r.id,r.team_id,r.title,r.expires_at,s.account_id FROM team_reviews r
 JOIN team_review_recipients s ON s.review_id=r.id
 JOIN team_memberships m ON m.tenure_id=s.tenure_id AND m.workspace_id=r.team_id AND m.account_id=s.account_id
 JOIN team_memberships author ON author.account_id=r.owner_id AND author.workspace_id=r.team_id AND author.role IN ('coach','manager')
 WHERE NOT r.withdrawn AND r.expires_at>now() AND r.movie IS NOT NULL;
