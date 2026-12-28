ALTER TABLE team_workspaces ADD COLUMN manager_id uuid REFERENCES accounts;
UPDATE team_workspaces SET manager_id = owner_id;
ALTER TABLE team_workspaces ALTER COLUMN manager_id SET NOT NULL;
ALTER TABLE team_memberships ADD COLUMN position text NOT NULL DEFAULT '';
ALTER TABLE team_memberships ADD COLUMN season text NOT NULL DEFAULT '';
ALTER TABLE team_memberships ADD COLUMN tenure_id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX team_member_tenure ON team_memberships(tenure_id);
CREATE TABLE team_offers (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES team_workspaces,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('coach','player')),
  position text NOT NULL,
  season text NOT NULL,
  expires_at timestamptz NOT NULL,
  UNIQUE (workspace_id, email)
);
