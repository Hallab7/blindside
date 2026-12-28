CREATE TABLE team_workspaces (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES accounts,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  operation_id uuid NOT NULL,
  UNIQUE(owner_id, operation_id)
);
CREATE TABLE team_memberships (
  workspace_id uuid NOT NULL REFERENCES team_workspaces,
  account_id uuid NOT NULL REFERENCES accounts,
  role text NOT NULL CHECK (role IN ('manager','coach','player')),
  PRIMARY KEY(workspace_id,account_id)
);
